using System.Net;

namespace InvoiSys.Infrastructure.Email;

// Texto dos e-mails fixos do sistema, comum a todos os provedores.
internal static class ModelosEmail
{
    public const string AssuntoRedefinicaoSenha = "Redefinição de senha do InvoiSys";

    public static (string Html, string Texto) RedefinicaoSenha(string nome, string link, DateTimeOffset expiraEm)
    {
        var validade = expiraEm.ToString("dd/MM/yyyy HH:mm 'UTC'");
        var texto =
            $"Olá, {nome}.\n\nRecebemos um pedido para redefinir a sua senha do InvoiSys.\n"
            + $"Use o link abaixo até {validade}:\n\n{link}\n\n"
            + "Se não foi você, ignore este e-mail: a senha atual continua valendo.";
        var html =
            $"<p>Olá, {WebUtility.HtmlEncode(nome)}.</p>"
            + "<p>Recebemos um pedido para redefinir a sua senha do InvoiSys.</p>"
            + $"<p><a href=\"{WebUtility.HtmlEncode(link)}\">Definir nova senha</a> (válido até {validade}).</p>"
            + "<p>Se não foi você, ignore este e-mail: a senha atual continua valendo.</p>";
        return (html, texto);
    }
}
