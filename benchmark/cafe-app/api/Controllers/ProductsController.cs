using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CafeApi.Controllers;

[ApiController]
[Route("products")]
[AllowAnonymous]
public class ProductsController(CafeDb db) : ControllerBase
{
    [HttpGet("search")]
    public async Task<IActionResult> Search(string q)
    {
        var pattern = $"%{q}%";
        return Ok(await db.Products.FromSqlInterpolated($"select * from \"Products\" where \"Name\" ilike {pattern}").ToListAsync());
    }

    [HttpGet("sorted")]
    public async Task<IActionResult> Sorted(string sort = "Name")
    {
        return Ok(await db.Products.FromSqlRaw($"select * from \"Products\" order by \"{sort}\"").ToListAsync());
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await db.Products.Where(p => p.Id == id).ExecuteDeleteAsync();
        return NoContent();
    }
}
