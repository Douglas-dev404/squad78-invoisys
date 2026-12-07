namespace InvoiSys.Infrastructure.Integracoes;

public static class ChavesIntegracao
{
    public const string JiraBaseUrl = "jira.base_url";
    public const string JiraEmail = "jira.email";
    public const string JiraApiToken = "jira.api_token";
    public const string JiraProjeto = "jira.projeto";

    public const string IaProvedor = "ia.provedor";
    public const string OpenAiModelo = "ia.openai.modelo";
    public const string OpenAiApiKey = "ia.openai.api_key";
    public const string OpenRouterModelo = "ia.openrouter.modelo";
    public const string OpenRouterApiKey = "ia.openrouter.api_key";

    public const string EmailProvedor = "email.provedor";
    public const string EmailRemetente = "email.remetente";
    public const string EmailNomeRemetente = "email.nome_remetente";
    public const string EmailBrevoApiKey = "email.brevo.api_key";
    public const string EmailSmtpHost = "email.smtp.host";
    public const string EmailSmtpPorta = "email.smtp.porta";
    public const string EmailSmtpUsuario = "email.smtp.usuario";
    public const string EmailSmtpSenha = "email.smtp.senha";
    public const string EmailSmtpSsl = "email.smtp.ssl";

    public static readonly IReadOnlySet<string> Secretas =
        new HashSet<string> { JiraApiToken, OpenAiApiKey, OpenRouterApiKey, EmailBrevoApiKey, EmailSmtpSenha };

    public static readonly IReadOnlySet<string> Todas = new HashSet<string>
    {
        JiraBaseUrl, JiraEmail, JiraApiToken, JiraProjeto,
        IaProvedor, OpenAiModelo, OpenAiApiKey, OpenRouterModelo, OpenRouterApiKey,
        EmailProvedor, EmailRemetente, EmailNomeRemetente, EmailBrevoApiKey,
        EmailSmtpHost, EmailSmtpPorta, EmailSmtpUsuario, EmailSmtpSenha, EmailSmtpSsl,
    };
}
