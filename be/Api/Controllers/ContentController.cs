using Microsoft.AspNetCore.Mvc;
using be.Application.Features.Cms;

namespace be.Api.Controllers;
[ApiController]
[Route("api/v1/content")]
public class ContentController(CmsQueries service) : ControllerBase
{
    [HttpGet("pages/{slug}")]
    public async Task<ActionResult<CmsPageResponse>> GetPublishedPage(string slug, [FromQuery] bool optional = false)
    {
        var page = await service.GetPublishedPage(slug, optional);
        if (page == null) Response.Headers.CacheControl = "no-store";
        return page == null ? NoContent() : Ok(page);
    }

    [HttpGet("settings")]
    public async Task<ActionResult<IReadOnlyList<SiteSettingResponse>>> GetPublicSettings()
    {
        return Ok(await service.GetPublicSettings());
    }
}
