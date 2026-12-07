namespace InvoiSys.Api.Contracts;

public sealed record SalvarJiraIn(string? BaseUrl, string? Email, string? Projeto, string? ApiToken);

public sealed record SalvarIaIn(string? Provedor, string? Modelo, string? ApiKey);

public sealed record IntegracaoJiraOut(
    string BaseUrl, string Email, string Projeto, bool TokenConfigurado, bool TokenDoSistema, bool Configurado);

public sealed record IntegracaoProvedorIaOut(string Modelo, bool ChaveConfigurada, bool ChaveDoSistema);

public sealed record IntegracaoIaOut(
    string Provedor, IntegracaoProvedorIaOut OpenAi, IntegracaoProvedorIaOut OpenRouter, bool Configurado);

public sealed record SalvarEmailIn(
    string? Provedor,
    string? Remetente,
    string? NomeRemetente,
    string? BrevoApiKey,
    string? SmtpHost,
    int? SmtpPorta,
    string? SmtpUsuario,
    string? SmtpSenha,
    bool? SmtpSsl);

public sealed record TestarEmailIn(string? Destino);

public sealed record IntegracaoEmailOut(
    string Provedor,
    string Remetente,
    string NomeRemetente,
    bool BrevoChaveConfigurada,
    bool BrevoChaveDoSistema,
    string SmtpHost,
    int SmtpPorta,
    string SmtpUsuario,
    bool SmtpSenhaConfigurada,
    bool SmtpSenhaDoSistema,
    bool SmtpSsl,
    bool Configurado);

public sealed record IntegracoesOut(IntegracaoJiraOut Jira, IntegracaoIaOut Ia, IntegracaoEmailOut Email);

public sealed record ResultadoTesteOut(bool Ok, string Mensagem, long DuracaoMs);

public sealed record EventoExecucaoOut(
    long Id,
    DateTimeOffset Em,
    string? Release,
    string Tipo,
    string Mensagem,
    string? Prompt,
    string? Resposta,
    string? Modelo,
    long? DuracaoMs);

public sealed record ExecucoesAoVivoOut(long UltimoId, IReadOnlyList<EventoExecucaoOut> Eventos);
