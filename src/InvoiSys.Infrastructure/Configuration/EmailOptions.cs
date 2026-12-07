namespace InvoiSys.Infrastructure.Configuration;

public sealed class EmailOptions
{
    public const string SecaoConfig = "Email";

    public const string ProvedorBrevo = "Brevo";

    public const string ProvedorSmtp = "Smtp";

    // "Brevo" (API HTTP, padrão) ou "Smtp" (Gmail, Outlook, servidor próprio).
    public string Provedor { get; set; } = ProvedorBrevo;

    public string ApiKey { get; set; } = string.Empty;

    // No Gmail o remetente é sempre a própria conta; vazio = usa SmtpUsuario.
    public string Remetente { get; set; } = string.Empty;

    public string NomeRemetente { get; set; } = "InvoiSys";

    public string Endpoint { get; set; } = "https://api.brevo.com/v3/smtp/email";

    public string SmtpHost { get; set; } = "smtp.gmail.com";

    public int SmtpPorta { get; set; } = 587;

    public string SmtpUsuario { get; set; } = string.Empty;

    // Gmail: "senha de app" de 16 letras (exige verificação em duas etapas), nunca a senha da conta.
    public string SmtpSenha { get; set; } = string.Empty;

    public bool SmtpSsl { get; set; } = true;

    public bool UsaSmtp => string.Equals(Provedor, ProvedorSmtp, StringComparison.OrdinalIgnoreCase);

    public string RemetenteEfetivo =>
        !string.IsNullOrWhiteSpace(Remetente) ? Remetente : SmtpUsuario;

    public bool EstaConfigurado => UsaSmtp
        ? !string.IsNullOrWhiteSpace(SmtpHost)
            && !string.IsNullOrWhiteSpace(SmtpUsuario)
            && !string.IsNullOrWhiteSpace(SmtpSenha)
            && !string.IsNullOrWhiteSpace(RemetenteEfetivo)
        : !string.IsNullOrWhiteSpace(ApiKey) && !string.IsNullOrWhiteSpace(Remetente);
}
