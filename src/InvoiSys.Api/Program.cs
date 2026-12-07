using InvoiSys.Api.Endpoints;
using InvoiSys.Api.Validacao;
using InvoiSys.Application;
using System.Text;
using InvoiSys.Domain.Ports;
using InvoiSys.Infrastructure;
using InvoiSys.Infrastructure.Auth;
using InvoiSys.Infrastructure.Configuration;
using InvoiSys.Infrastructure.Database;
using InvoiSys.Infrastructure.Integracoes;
using InvoiSys.Domain.Entities;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using InvoiSys.Api.Auth;


if (args.Contains("--healthcheck"))
{
    return await ExecutarHealthCheckAsync();
}

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi(o => o.AddDocumentTransformer<BearerSecuritySchemeTransformer>());
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddApplication(builder.Configuration);
builder.Services.AddValidacaoDeEntrada();

var auth = builder.Configuration.GetSection(AuthOptions.SecaoConfig).Get<AuthOptions>()!;
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(opcoes =>
    {
        opcoes.MapInboundClaims = false;
        opcoes.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = auth.Jwt.Emissor,
            ValidAudience = auth.Jwt.Audiencia,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(auth.Jwt.Chave)),
            ValidateIssuerSigningKey = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = "name",
            RoleClaimType = "role",
        };
        opcoes.Events = new JwtBearerEvents
        {
            OnTokenValidated = async contexto =>
            {
                var usuarios = contexto.HttpContext.RequestServices.GetRequiredService<IUsuarioRepository>();
                var ativo = Guid.TryParse(contexto.Principal?.FindFirst("sub")?.Value, out var id)
                    && await usuarios.BuscarPorIdAsync(id, contexto.HttpContext.RequestAborted) is { Ativo: true };

                if (!ativo)
                {
                    contexto.Fail("Usuário inexistente ou desativado.");
                }
            },
        };
    });
builder.Services.AddAuthorization(opcoes =>
    opcoes.AddPolicy("Admin", politica => politica.RequireRole(Usuario.PapelAdmin)));
builder.Services.AddProblemDetails();
builder.Services.AddCorsConfiguravel();
builder.Services.AddLimiteDeLogin();
builder.Services.AddProxyReverso();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();

    app.UseSwaggerUI(opcoes =>
    {
        opcoes.SwaggerEndpoint("/openapi/v1.json", "InvoiSys API v1");
        opcoes.DocumentTitle = "InvoiSys API";
    });
}

// Migração no startup é opt-in por flag, nunca por ambiente (ADR-016).
if (app.Configuration.GetValue<bool>("Database:MigrarAoIniciar"))
{
    await using var escopo = app.Services.CreateAsyncScope();
    var contexto = escopo.ServiceProvider.GetRequiredService<InvoiSysDbContext>();
    await contexto.Database.MigrateAsync();
}

// Integrações salvas na tela (Jira e IA) valem por cima das variáveis de ambiente; carrega antes de atender.
try
{
    await using var escopoIntegracoes = app.Services.CreateAsyncScope();
    await escopoIntegracoes.ServiceProvider.GetRequiredService<AdministracaoIntegracoes>().CarregarAsync();
}
catch (Exception exc) when (exc is not OperationCanceledException)
{
    // Sem o banco a API segue com as variáveis de ambiente; a tela de Integrações volta a valer no próximo boot.
    app.Logger.LogWarning(exc, "Não foi possível carregar as integrações salvas; usando só as variáveis de ambiente.");
}

await using (var escopoAuth = app.Services.CreateAsyncScope())
{
    await escopoAuth.ServiceProvider.GetRequiredService<AdminInicialSemeador>().SemearAsync();
}
app.UseProxyReverso();
app.UseStatusCodePages();
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new StatusSaude("ok")))
    .WithName("Health")
    .WithSummary("Verificação de que a API está no ar.")
    .Produces<StatusSaude>();
app.MapAuthEndpoints();
app.MapJiraEndpoints();
app.MapReleaseEndpoints();
app.MapRevisaoEndpoints();
app.MapItemComunicadoEndpoints();
app.MapExportacaoEndpoints();
app.MapBrandingEndpoints();
app.MapDashboardEndpoints();
app.MapUsuarioEndpoints();
app.MapIntegracaoEndpoints();
app.MapDestinatarioEndpoints();

app.Run();
return 0;

static async Task<int> ExecutarHealthCheckAsync()
{
    var porta = Environment.GetEnvironmentVariable("ASPNETCORE_HTTP_PORTS") ?? "8080";

    using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(4) };

    try
    {
        var resposta = await http.GetAsync($"http://localhost:{porta}/health");
        return resposta.IsSuccessStatusCode ? 0 : 1;
    }
    catch (Exception exc) when (exc is HttpRequestException or TaskCanceledException)
    {
        return 1;
    }
}

public sealed record StatusSaude(string Status);

// Exposto para o WebApplicationFactory dos testes de integração.
public partial class Program;
