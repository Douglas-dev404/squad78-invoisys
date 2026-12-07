using System.Net;
using System.Net.Mail;
using System.Net.Sockets;
using System.Text;
using InvoiSys.Domain.Ports;
using InvoiSys.Infrastructure.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace InvoiSys.Infrastructure.Email;

// Envio por SMTP (Gmail com senha de app, Outlook, servidor próprio). Mesma porta do adapter da Brevo.
public sealed class SmtpEnvioEmail(
    IOptions<EmailOptions> options,
    ILogger<SmtpEnvioEmail> logger) : IEnvioEmail
{
    private static readonly TimeSpan LimiteDeEnvio = TimeSpan.FromSeconds(20);

    private readonly EmailOptions _opcoes = options.Value;

    public Task EnviarRedefinicaoSenhaAsync(
        string email,
        string nome,
        string link,
        DateTimeOffset expiraEm,
        CancellationToken cancellationToken = default)
    {
        var (html, texto) = ModelosEmail.RedefinicaoSenha(nome, link, expiraEm);
        return EnviarAsync(email, nome, ModelosEmail.AssuntoRedefinicaoSenha, html, texto, cancellationToken);
    }

    public Task EnviarComunicadoAsync(
        string email,
        string nome,
        string assunto,
        string corpoHtml,
        string corpoTexto,
        CancellationToken cancellationToken = default) =>
        EnviarAsync(email, nome, assunto, corpoHtml, corpoTexto, cancellationToken);

    private async Task EnviarAsync(
        string email,
        string nome,
        string assunto,
        string html,
        string texto,
        CancellationToken cancellationToken)
    {
        using var mensagem = Montar(email, nome, assunto, html, texto);

        using var smtp = new SmtpClient(_opcoes.SmtpHost, _opcoes.SmtpPorta)
        {
            EnableSsl = _opcoes.SmtpSsl,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(_opcoes.SmtpUsuario, _opcoes.SmtpSenha),
            Timeout = (int)LimiteDeEnvio.TotalMilliseconds,
        };

        using var limite = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limite.CancelAfter(LimiteDeEnvio);

        try
        {
            await smtp.SendMailAsync(mensagem, limite.Token);
        }
        catch (SmtpException exc)
        {
            // Só o código do SMTP vai ao log: a mensagem do servidor pode citar a conta.
            logger.LogError(
                "SMTP recusou o envio ({Codigo}) em {Host}:{Porta}",
                exc.StatusCode,
                _opcoes.SmtpHost,
                _opcoes.SmtpPorta);
            throw new EnvioEmailException(MensagemParaCodigo(exc.StatusCode), exc);
        }
        catch (Exception exc) when (!cancellationToken.IsCancellationRequested
            && exc is IOException or SocketException or OperationCanceledException or TimeoutException
                or InvalidOperationException)
        {
            logger.LogError(exc, "Falha de rede ao enviar e-mail por SMTP em {Host}", _opcoes.SmtpHost);
            throw new EnvioEmailException("Provedor de e-mail indisponível.", exc);
        }
    }

    private MailMessage Montar(string email, string nome, string assunto, string html, string texto)
    {
        MailMessage mensagem;
        try
        {
            mensagem = new MailMessage
            {
                From = new MailAddress(_opcoes.RemetenteEfetivo, _opcoes.NomeRemetente, Encoding.UTF8),
                // CR/LF no assunto viraria cabeçalho novo.
                Subject = assunto.ReplaceLineEndings(" "),
                SubjectEncoding = Encoding.UTF8,
                BodyEncoding = Encoding.UTF8,
                IsBodyHtml = false,
            };
            mensagem.To.Add(new MailAddress(email, nome.ReplaceLineEndings(" "), Encoding.UTF8));
        }
        catch (FormatException exc)
        {
            throw new EnvioEmailException("Endereço de e-mail inválido.", exc);
        }

        mensagem.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(texto, Encoding.UTF8, "text/plain"));
        mensagem.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, Encoding.UTF8, "text/html"));
        return mensagem;
    }

    private static string MensagemParaCodigo(SmtpStatusCode codigo) => codigo switch
    {
        SmtpStatusCode.MustIssueStartTlsFirst => "O provedor de e-mail exige conexão segura (TLS).",
        SmtpStatusCode.ClientNotPermitted => "Credenciais do provedor de e-mail recusadas.",
        SmtpStatusCode.MailboxUnavailable => "O provedor recusou o endereço do destinatário.",
        SmtpStatusCode.ExceededStorageAllocation => "Limite de envio do provedor atingido.",
        _ => "Provedor de e-mail recusou o envio.",
    };
}
