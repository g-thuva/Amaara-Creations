using be.Application.Abstractions.Audit;
using be.Application.Common;
using be.Application.Features.Checkout;
using be.Application.Features.CustomDesigns;
using be.Domain.Common;
using be.Domain.CustomDesigns;
using be.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Options;

namespace be.Tests;

public sealed class BuilderSetupTests
{
    [Fact]
    public async Task FirstDraftCanBeSavedAndPublishedWithoutDevelopmentSeeding()
    {
        await using var db = Context();
        var audit = new CapturedAudit();
        var pricing = new CustomStickerPricingService();
        var settings = Options.Create(new CheckoutOptions { Currency = "CHF" });
        var service = new BuilderConfigurationService(db, pricing, audit, new TestRequestActor("staff"), settings);
        var queries = new BuilderQueries(db, pricing, settings);
        var draft = await service.CreateDraft(Request(), default);
        Assert.Equal(1, draft.VersionNumber);
        Assert.Equal("Draft", draft.Status);
        Assert.Null(await queries.GetConfiguration(default, optional: true));
        Assert.Equal("CustomBuilderDraftCreated", Assert.Single(audit.Actions));
        var duplicate = await Assert.ThrowsAsync<CommerceException>(() => service.CreateDraft(Request(), default));
        Assert.Equal(409, duplicate.Status);
        await service.Publish(draft.Id, default);
        var published = await queries.GetConfiguration(default);
        Assert.Equal(draft.Id, published!.Id);
        Assert.Null(published.PricePerSquareUnit);
        Assert.Null(published.InternalNotes);
        Assert.All(published.Options, option => Assert.Null(option.UnitPriceAdjustment));
        var next = await db.CustomBuilderConfigurationVersions.SingleAsync(version => version.Status == BuilderVersionStatus.Draft);
        Assert.Equal(2, next.VersionNumber);
        var quote = await queries.Quote(new CustomQuoteRequest { Width = 2, Height = 2, Quantity = 3, ShapeCode = "rectangle" }, default);
        Assert.Equal("CHF", quote.Currency);
        Assert.Equal(6m, quote.Subtotal);
    }

    [Theory]
    [InlineData("LKR", 2)]
    [InlineData("CHF", 0)]
    public async Task InvalidOrWrongCurrencyConfigurationIsNeverSaved(string currency, int minimumWidth)
    {
        await using var db = Context();
        var service = new BuilderConfigurationService(db, new(), new CapturedAudit(), new TestRequestActor("staff"), Options.Create(new CheckoutOptions { Currency = "CHF" }));
        var request = Request();
        request.Currency = currency;
        request.MinimumWidth = minimumWidth;
        await Assert.ThrowsAsync<RequestValidationException>(() => service.CreateDraft(request, default));
        Assert.Empty(await db.CustomBuilderConfigurationVersions.ToListAsync());
    }

    // In-memory cases exercise setup behavior; they do not prove SQL transaction isolation.
    private static ApplicationDbContext Context() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString())
        .ConfigureWarnings(warnings => warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)).Options);

    private static UpdateBuilderConfigurationRequest Request() => new()
    {
        Currency = "CHF", MeasurementUnit = "cm", MinimumWidth = 2, MaximumWidth = 20, WidthStep = 1,
        MinimumHeight = 2, MaximumHeight = 20, HeightStep = 1, MinimumQuantity = 1, MaximumQuantity = 100,
        QuantityStep = 1, PricePerSquareUnit = 0.5m, ProofRequired = true, InternalNotes = "Test fixture pricing only",
        Options = [new CustomBuilderOptionDto { Group = "Shape", Code = "rectangle", Label = "Rectangle", IsActive = true }]
    };

    private sealed class CapturedAudit : IAuditService
    {
        public List<string> Actions { get; } = [];
        public Task RecordAsync(string action, string entityType, string? entityId, object? oldValues, object? newValues, AuditActor actor, CancellationToken cancellationToken = default)
        {
            Actions.Add(action);
            return Task.CompletedTask;
        }
    }
}
