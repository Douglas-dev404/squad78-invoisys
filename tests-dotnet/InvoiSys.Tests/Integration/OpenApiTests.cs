using System.Net;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace InvoiSys.Tests.Integration;

public class OpenApiTests
{
    private static WebApplicationFactory<Program> CriarApp() =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseEnvironment("Development"));

    private static async Task<JsonDocument> BuscarSpecAsync()
    {
        using var app = CriarApp();
        using var client = app.CreateClient();

        var resposta = await client.GetAsync("/openapi/v1.json");
        resposta.StatusCode.Should().Be(HttpStatusCode.OK);

        return JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Swagger_UI_e_servido_em_development_lendo_o_spec_gerado()
    {
        using var app = CriarApp();
        using var client = app.CreateClient();

        var pagina = await client.GetAsync("/swagger/index.html");
        pagina.StatusCode.Should().Be(HttpStatusCode.OK);

        var configuracao = await client.GetStringAsync("/swagger/index.js");
        configuracao.Should().Contain("/openapi/v1.json");
    }

    [Fact]
    public async Task Swagger_UI_e_spec_nao_ficam_expostos_fora_de_development()
    {
        using var app = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseEnvironment("Production"));
        using var client = app.CreateClient();

        (await client.GetAsync("/swagger/index.html")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.GetAsync("/openapi/v1.json")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Spec_publica_todas_as_rotas_da_API()
    {
        using var spec = await BuscarSpecAsync();

        var caminhos = spec.RootElement.GetProperty("paths")
            .EnumerateObject()
            .Select(p => p.Name)
            .ToList();

        caminhos.Should().BeEquivalentTo([
            "/api/v1/auth/forgot-password",
            "/api/v1/auth/resend-forgot-password",
            "/api/v1/auth/reset-password",
            "/health",
            "/api/v1/branding/highlights",
            "/api/v1/dashboard",
            "/api/v1/jira/versoes",
            "/api/v1/exportacoes",
            "/api/v1/exportacoes/{id}",
            "/api/v1/releases",
            "/api/v1/releases/{chaveRelease}",
            "/api/v1/releases/{chaveRelease}/aprovar",
            "/api/v1/releases/{chaveRelease}/reprovar",
            "/api/v1/releases/{chaveRelease}/reabrir",
            "/api/v1/releases/{chaveRelease}/historias",
            "/api/v1/releases/{chaveRelease}/processar",
            "/api/v1/releases/{chaveRelease}/itens/{itemId}",
            "/api/v1/releases/{chaveRelease}/itens/{itemId}/excluir",
            "/api/v1/releases/{chaveRelease}/itens/{itemId}/reincluir",
            "/api/v1/releases/{chaveRelease}/exportar",
            "/api/v1/releases/{chaveRelease}/enviar",
            "/api/v1/auth/login",
            "/api/v1/auth/me",
            "/api/v1/auth/logout",
            "/api/v1/usuarios",
            "/api/v1/usuarios/{id}/desativar",
            "/api/v1/integracoes",
            "/api/v1/integracoes/jira",
            "/api/v1/integracoes/ia",
            "/api/v1/integracoes/jira/testar",
            "/api/v1/integracoes/ia/testar",
            "/api/v1/integracoes/email",
            "/api/v1/integracoes/email/testar",
            "/api/v1/execucoes/ao-vivo",
            "/api/v1/destinatarios",
            "/api/v1/destinatarios/{id}",
            "/api/v1/destinatarios/{id}/desativar",
            "/api/v1/destinatarios/{id}/reativar",
        ]);
    }

    [Fact]
    public async Task Rotas_com_validacao_de_entrada_continuam_documentando_422()
    {
        using var spec = await BuscarSpecAsync();
        var caminhos = spec.RootElement.GetProperty("paths");

        foreach (var acao in new[] { "aprovar", "reprovar", "reabrir" })
        {
            caminhos.GetProperty($"/api/v1/releases/{{chaveRelease}}/{acao}")
                .GetProperty("post").GetProperty("responses").TryGetProperty("422", out _)
                .Should().BeTrue();
        }

        caminhos.GetProperty("/api/v1/releases/{chaveRelease}/itens/{itemId}")
            .GetProperty("patch").GetProperty("responses").TryGetProperty("422", out _)
            .Should().BeTrue();
    }

    [Fact]
    public async Task Spec_declara_o_esquema_Bearer_para_o_botao_Authorize()
    {
        using var spec = await BuscarSpecAsync();

        spec.RootElement.GetProperty("components").GetProperty("securitySchemes")
            .GetProperty("Bearer").GetProperty("scheme").GetString().Should().Be("bearer");
    }

    [Fact]
    public async Task Destaques_publicam_resposta_array_com_os_campos_do_contrato()
    {
        using var spec = await BuscarSpecAsync();

        var schema = spec.RootElement.GetProperty("paths")
            .GetProperty("/api/v1/branding/highlights").GetProperty("get")
            .GetProperty("responses").GetProperty("200")
            .GetProperty("content").GetProperty("application/json").GetProperty("schema");

        schema.GetProperty("type").GetString().Should().Be("array");
        schema.GetProperty("items").GetProperty("$ref").GetString().Should().Contain("DestaqueOut");
        spec.RootElement.GetProperty("components").GetProperty("schemas")
            .GetProperty("DestaqueOut").GetProperty("properties").EnumerateObject()
            .Select(p => p.Name).Should().BeEquivalentTo("id", "titulo", "descricao", "icone");
    }

    [Fact]
    public async Task Cada_rota_descreve_o_formato_da_resposta_de_sucesso()
    {
        using var spec = await BuscarSpecAsync();

        var processar = spec.RootElement
            .GetProperty("paths")
            .GetProperty("/api/v1/releases/{chaveRelease}/processar")
            .GetProperty("post");

        var ok = processar.GetProperty("responses").GetProperty("200");

        ok.TryGetProperty("content", out var content).Should().BeTrue(
            "a resposta de sucesso precisa declarar o corpo que devolve");

        content.GetProperty("application/json")
            .GetProperty("schema")
            .GetProperty("$ref")
            .GetString()
            .Should().Contain("ReleaseProcessadaOut");
    }

    [Fact]
    public async Task Schemas_dos_DTOs_sao_publicados_com_seus_campos()
    {
        using var spec = await BuscarSpecAsync();

        var schemas = spec.RootElement.GetProperty("components").GetProperty("schemas");

        var nomes = schemas.EnumerateObject().Select(s => s.Name).ToList();
        nomes.Should().Contain(["ReleaseOut", "ReleaseProcessadaOut", "ItemComunicadoOut"]);

        var campos = schemas.GetProperty("ItemComunicadoOut")
            .GetProperty("properties")
            .EnumerateObject()
            .Select(p => p.Name)
            .ToList();

        campos.Should().BeEquivalentTo("categoria", "texto", "origens");
    }

    [Fact]
    public async Task Respostas_de_erro_documentadas_incluem_o_gate_de_nao_configurado()
    {
        using var spec = await BuscarSpecAsync();

        var respostas = spec.RootElement
            .GetProperty("paths")
            .GetProperty("/api/v1/releases/{chaveRelease}/processar")
            .GetProperty("post")
            .GetProperty("responses");

        respostas.TryGetProperty("501", out _).Should().BeTrue();
        respostas.TryGetProperty("502", out _).Should().BeTrue();

        respostas.TryGetProperty("409", out _).Should().BeTrue();
    }
}
