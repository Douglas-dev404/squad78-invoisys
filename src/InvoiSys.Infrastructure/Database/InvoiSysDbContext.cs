using InvoiSys.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace InvoiSys.Infrastructure.Database;

public sealed class InvoiSysDbContext(DbContextOptions<InvoiSysDbContext> options)
    : DbContext(options)
{
    public DbSet<Release> Releases => Set<Release>();

    public DbSet<HistoriaJira> HistoriasJira => Set<HistoriaJira>();

    public DbSet<VersaoComunicado> VersoesComunicado => Set<VersaoComunicado>();

    public DbSet<ItemComunicado> ItensComunicado => Set<ItemComunicado>();

    public DbSet<Usuario> Usuarios => Set<Usuario>();

    public DbSet<ExecucaoPipeline> ExecucoesPipeline => Set<ExecucaoPipeline>();

    public DbSet<ComunicadoExportado> ComunicadosExportados => Set<ComunicadoExportado>();

    public DbSet<DestaqueHero> DestaquesHero => Set<DestaqueHero>();

    public DbSet<TokenRedefinicaoSenha> TokensRedefinicaoSenha => Set<TokenRedefinicaoSenha>();

    public DbSet<ConfiguracaoIntegracao> ConfiguracoesIntegracao => Set<ConfiguracaoIntegracao>();
    public DbSet<Destinatario> Destinatarios => Set<Destinatario>();

    public DbSet<EnvioComunicado> EnviosComunicado => Set<EnvioComunicado>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(InvoiSysDbContext).Assembly);
    }
}
