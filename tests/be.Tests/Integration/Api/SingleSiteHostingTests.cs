using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;

namespace be.Tests;

public sealed class SingleSiteHostingTests
{
    [Fact]
    public async Task SingleSiteServesBothAppsWithoutMaskingApiOrFileErrors()
    {
        var webRoot = Path.Combine(Path.GetTempPath(), "amaara-iis-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(webRoot, "staff"));
        await File.WriteAllTextAsync(Path.Combine(webRoot, "index.html"), "storefront-marker");
        await File.WriteAllTextAsync(Path.Combine(webRoot, "staff", "index.html"), "staff-marker");
        await File.WriteAllTextAsync(Path.Combine(webRoot, "favicon.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>");
        try
        {
            await using var original = new CommerceApiFactory();
            await using var factory = original.WithWebHostBuilder(builder =>
            {
                builder.UseWebRoot(webRoot);
                builder.UseSetting("Hosting:SingleSite", "true");
                builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(
                    new Dictionary<string, string?> { ["Hosting:SingleSite"] = "true" }));
            });
            using var client = factory.CreateClient(new() { BaseAddress = new Uri("https://localhost") });
            Assert.Contains("storefront-marker", await client.GetStringAsync("/products/123"));
            Assert.Contains("staff-marker", await client.GetStringAsync("/staff/admin/orders"));
            var icon = await client.GetAsync("/favicon.svg");
            Assert.Equal(HttpStatusCode.OK, icon.StatusCode);
            Assert.Equal("image/svg+xml", icon.Content.Headers.ContentType?.MediaType);
            foreach (var page in new[] { "/products/123", "/staff/admin/orders" })
            {
                var response = await client.GetAsync(page);
                Assert.Contains("script-src 'self'", response.Headers.GetValues("Content-Security-Policy").Single());
            }
            var health = await client.GetAsync("/health/live");
            Assert.Contains("default-src 'none'", health.Headers.GetValues("Content-Security-Policy").Single());
            foreach (var path in new[] { "/api/missing", "/api/v1/missing", "/uploads/missing.png", "/uploads/missing", "/assets/missing.js", "/staff/assets/missing", "/App_Data/keys", "/appsettings.json" })
            {
                var response = await client.GetAsync(path);
                Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
                Assert.DoesNotContain("storefront-marker", await response.Content.ReadAsStringAsync());
                Assert.DoesNotContain("staff-marker", await response.Content.ReadAsStringAsync());
            }
            Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsync("/products/123", null)).StatusCode);
        }
        finally { Directory.Delete(webRoot, recursive: true); }
    }
}

