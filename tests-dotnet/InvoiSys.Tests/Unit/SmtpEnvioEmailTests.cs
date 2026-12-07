using System.Net;
using System.Net.Sockets;
using System.Text;
using FluentAssertions;
using InvoiSys.Domain.Ports;
using InvoiSys.Infrastructure.Configuration;
using InvoiSys.Infrastructure.Email;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace InvoiSys.Tests.Unit;

public class SmtpEnvioEmailTests
{
    // Servidor SMTP mínimo em loopback: aceita uma mensagem e guarda o que recebeu.
    private sealed class ServidorSmtpFalso : IAsyncDisposable
    {
        private readonly TcpListener _escuta = new(IPAddress.Loopback, 0);
        private readonly CancellationTokenSource _cts = new();
        private readonly Task _laco;
        private readonly string? _recusaRcpt;

        public ServidorSmtpFalso(string? recusaRcpt = null)
        {
            _recusaRcpt = recusaRcpt;
            _escuta.Start();
            _laco = Task.Run(AtenderAsync);
        }

        public int Porta => ((IPEndPoint)_escuta.LocalEndpoint).Port;

        public string Recebido { get; private set; } = string.Empty;

        private async Task AtenderAsync()
        {
            try
            {
                using var cliente = await _escuta.AcceptTcpClientAsync(_cts.Token);
                using var rede = cliente.GetStream();
                using var leitor = new StreamReader(rede, Encoding.ASCII);
                await using var escritor = new StreamWriter(rede, new ASCIIEncoding()) { NewLine = "\r\n", AutoFlush = true };
                await escritor.WriteLineAsync("220 falso ESMTP");
                var dados = new StringBuilder();
                var emDados = false;
                while (await leitor.ReadLineAsync(_cts.Token) is { } linha)
                {
                    if (emDados)
                    {
                        if (linha == ".")
                        {
                            emDados = false;
                            Recebido = dados.ToString();
                            await escritor.WriteLineAsync("250 aceito");
                            continue;
                        }

                        dados.AppendLine(linha);
                        continue;
                    }

                    if (linha.StartsWith("EHLO", StringComparison.OrdinalIgnoreCase)
                        || linha.StartsWith("HELO", StringComparison.OrdinalIgnoreCase))
                    {
                        await escritor.WriteLineAsync("250 falso");
                    }
                    else if (linha.StartsWith("RCPT", StringComparison.OrdinalIgnoreCase)
                        && _recusaRcpt is not null && linha.Contains(_recusaRcpt, StringComparison.OrdinalIgnoreCase))
                    {
                        await escritor.WriteLineAsync("550 caixa inexistente");
                    }
                    else if (linha.StartsWith("DATA", StringComparison.OrdinalIgnoreCase))
                    {
                        emDados = true;
                        await escritor.WriteLineAsync("354 envie");
                    }
                    else if (linha.StartsWith("QUIT", StringComparison.OrdinalIgnoreCase))
                    {
                        await escritor.WriteLineAsync("221 tchau");
                        break;
                    }
                    else
                    {
                        await escritor.WriteLineAsync("250 ok");
                    }
                }
            }
            catch (OperationCanceledException)
            {
            }
            catch (IOException)
            {
            }
        }

        public async ValueTask DisposeAsync()
        {
            await _cts.CancelAsync();
            _escuta.Stop();
            try
            {
                await _laco;
            }
            catch (Exception)
            {
            }
        }
    }

    private static SmtpEnvioEmail Criar(int porta) => new(
        Options.Create(new EmailOptions
        {
            Provedor = EmailOptions.ProvedorSmtp,
            SmtpHost = "127.0.0.1",
            SmtpPorta = porta,
            SmtpUsuario = "demo@invoisys.test",
            SmtpSenha = "senha-de-app",
            SmtpSsl = false,
            NomeRemetente = "InvoiSys",
        }),
        NullLogger<SmtpEnvioEmail>.Instance);

    [Fact]
    public async Task EnviarComunicado_entrega_a_mensagem_html_e_texto_ao_servidor()
    {
        await using var servidor = new ServidorSmtpFalso();

        await Criar(servidor.Porta).EnviarComunicadoAsync(
            "ana@cliente.test", "Ana", "Release 2026.10.0", "<h1>Novidades</h1>", "Novidades");

        servidor.Recebido.Should().Contain("To: \"Ana\" <ana@cliente.test>");
        servidor.Recebido.Should().Contain("From: \"InvoiSys\" <demo@invoisys.test>");
        servidor.Recebido.Should().Contain("Subject: Release 2026.10.0");
        servidor.Recebido.Should().Contain("text/plain").And.Contain("text/html");
    }

    [Fact]
    public async Task Assunto_com_quebra_de_linha_nao_injeta_cabecalho()
    {
        await using var servidor = new ServidorSmtpFalso();

        await Criar(servidor.Porta).EnviarComunicadoAsync(
            "ana@cliente.test", "Ana", "Oi\r\nBcc: invasor@x.test", "<p>x</p>", "x");

        servidor.Recebido.Should().NotContain("\nBcc: invasor@x.test");
    }

    [Fact]
    public async Task EnviarRedefinicaoSenha_leva_o_link()
    {
        await using var servidor = new ServidorSmtpFalso();

        await Criar(servidor.Porta).EnviarRedefinicaoSenhaAsync(
            "ana@cliente.test", "Ana", "https://front.test/redefinir-senha#token=abc", DateTimeOffset.UtcNow.AddHours(1));

        servidor.Recebido.Should().Contain("Subject: =?utf-8?").And.Contain("text/html");
    }

    [Fact]
    public async Task Destinatario_recusado_pelo_servidor_vira_EnvioEmailException()
    {
        await using var servidor = new ServidorSmtpFalso(recusaRcpt: "morto@cliente.test");

        var acao = () => Criar(servidor.Porta).EnviarComunicadoAsync(
            "morto@cliente.test", "Morto", "Assunto", "<p>x</p>", "x");

        await acao.Should().ThrowAsync<EnvioEmailException>();
    }

    [Fact]
    public async Task Servidor_fora_do_ar_vira_EnvioEmailException_sem_vazar_credencial()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var portaLivre = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();

        var acao = () => Criar(portaLivre).EnviarComunicadoAsync("a@b.test", "A", "Assunto", "<p>x</p>", "x");

        var erro = await acao.Should().ThrowAsync<EnvioEmailException>();
        erro.Which.Message.Should().NotContain("senha-de-app");
    }

    [Fact]
    public async Task Endereco_invalido_vira_EnvioEmailException()
    {
        var acao = () => Criar(1).EnviarComunicadoAsync("isto-nao-e-email", "X", "Assunto", "<p>x</p>", "x");

        await acao.Should().ThrowAsync<EnvioEmailException>();
    }
}
