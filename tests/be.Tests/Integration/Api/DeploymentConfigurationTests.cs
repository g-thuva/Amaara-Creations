using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using be.Domain.Cms;
using be.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;

namespace be.Tests;

public sealed class DeploymentConfigurationTests
{
    [Fact]
    public async Task OptionalCmsContentIsEmptyUntilPublishedAndDraftsStayPrivate()
    {
        await using var factory = new CommerceApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/v1/content/pages/home")).StatusCode);
        var empty = await client.GetAsync("/api/v1/content/pages/home?optional=true");
        Assert.Equal(HttpStatusCode.NoContent, empty.StatusCode);
        Assert.True(empty.Headers.CacheControl!.NoStore);
        Assert.Equal("", await empty.Content.ReadAsStringAsync());
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var page = new CmsPage { Slug = "home", Title = "Unpublished home", IsPublished = false };
        db.CmsPages.Add(page);
        await db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await client.GetAsync("/api/v1/content/pages/home?optional=true")).StatusCode);
        page.IsPublished = true;
        await db.SaveChangesAsync();
        var published = await client.GetFromJsonAsync<JsonElement>("/api/v1/content/pages/home?optional=true");
        Assert.Equal("home", published.GetProperty("slug").GetString());
        Assert.True(published.GetProperty("isPublished").GetBoolean());
    }

    [Fact]
    public async Task MissingBuilderIsAnOptionalEmptyStateButQuotesAndRequiredReadsRemainUnavailable()
    {
        await using var factory = new CommerceApiFactory();
        using var client = factory.CreateClient();
        var optional = await client.GetAsync("/api/v1/custom-builder/config?optional=true");
        Assert.Equal(HttpStatusCode.NoContent, optional.StatusCode);
        Assert.True(optional.Headers.CacheControl!.NoStore);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.GetAsync("/api/v1/custom-builder/config")).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.PostAsJsonAsync("/api/v1/custom-builder/quote", new { width = 2, height = 2, quantity = 1 })).StatusCode);
    }

    [Fact]
    public async Task OnlyCatalogStaffCanCreateTheFirstBuilderDraft()
    {
        await using var factory = new CommerceApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/admin/custom-builder/draft", new { })).StatusCode);
        client.DefaultRequestHeaders.Add("X-Test-User", "customer");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/v1/admin/custom-builder/draft", new { })).StatusCode);
        client.DefaultRequestHeaders.Remove("X-Test-User");
        client.DefaultRequestHeaders.Add("X-Test-User", "admin");
        var response = await client.GetFromJsonAsync<JsonElement>("/api/v1/admin/custom-builder");
        Assert.Equal("LKR", response.GetProperty("currency").GetString());
        Assert.Equal(JsonValueKind.Null, response.GetProperty("draft").ValueKind);
    }
}
