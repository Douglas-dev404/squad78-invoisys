using System.Net.Http.Json;
using InvoiSys.Domain.Ports;
using InvoiSys.Infrastructure.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace InvoiSys.Infrastructure.Email;

public sealed class BrevoEnvioEmail(
    HttpClient http,
    IOptions<EmailOptions> options,
    ILogger<BrevoEnvioEmail> logger) : IEnvioEmail
{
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
        var payload = new
        {
            sender = new { name = _opcoes.NomeRemetente, email = _opcoes.Remetente },
            to = new[] { new { email, name = nome } },
            subject = assunto,
            htmlContent = html,
            textContent = texto,
        };

        HttpResponseMessage resposta;
        try
        {
            // A chave vai por requisição: ela pode ser trocada na tela de Integrações sem reiniciar.
            using var requisicao = new HttpRequestMessage(HttpMethod.Post, _opcoes.Endpoint)
            {
                Content = JsonContent.Create(payload),
            };
            requisicao.Headers.Add("api-key", _opcoes.ApiKey);
            resposta = await http.SendAsync(requisicao, cancellationToken);
        }
        catch (Exception exc) when (exc is HttpRequestException or TaskCanceledException
            && !cancellationToken.IsCancellationRequested)
        {
            logger.LogError(exc, "Falha de rede ao enviar e-mail pela Brevo");
            throw new EnvioEmailException("Provedor de e-mail indisponível.", exc);
        }

        using (resposta)
        {
            if (resposta.IsSuccessStatusCode)
            {
                return;
            }

            var status = (int)resposta.StatusCode;
            var corpo = await resposta.Content.ReadAsStringAsync(cancellationToken);
            corpo = corpo.Length > 500 ? corpo[..500] : corpo;

            logger.LogError(
                "Brevo respondeu erro {Status}: {Corpo}",
                status,
                status is 401 or 403 ? "(corpo omitido: pode ecoar a credencial)" : corpo);

            // Corpo da resposta só no log: esta mensagem chega a quem chamou a API.
            throw new EnvioEmailException($"Provedor de e-mail retornou {status}.");
        }
    }
}
