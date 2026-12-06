using System.Text.Json;
using be.Domain.Identity;
using be.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection;

namespace be.Tests;

public sealed class BuilderDraftTests
{
    [SqlCommerceFact]
    public async Task FirstDraftSavesOnMigratedDatabaseAndCanBeRequestedAgain()
    {
        var connection = new SqlConnectionStringBuilder(Environment.GetEnvironmentVariable("AMAARA_TEST_SQL_CONNECTION")!);
        Assert.StartsWith("AmaaraPhase6Tests_", connection.InitialCatalog);
        connection.InitialCatalog = "AmaaraPhase6Tests_BuilderDraft_" + Guid.NewGuid().ToString("N");
        await using var factory = new CommerceApiFactory(connection.ConnectionString);
        using var client = factory.CreateClient();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            db.Add(new User { Id = "admin", UserName = "builder-admin@example.test", Name = "Builder admin" });
            await db.SaveChangesAsync();
        }
        client.DefaultRequestHeaders.Add("X-Test-User", "admin");

        using var first = await client.PostAsync("/api/v1/admin/custom-builder/draft", null);
        first.EnsureSuccessStatusCode();
        using var draft = JsonDocument.Parse(await first.Content.ReadAsStringAsync());
        using var second = await client.PostAsync("/api/v1/admin/custom-builder/draft", null);
        second.EnsureSuccessStatusCode();
        using var repeated = JsonDocument.Parse(await second.Content.ReadAsStringAsync());
        Assert.Equal(draft.RootElement.GetProperty("id").GetInt32(), repeated.RootElement.GetProperty("id").GetInt32());
    }
}
