using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;

namespace CafeApi.Controllers;

[ApiController]
[Route("staff")]
public class StaffController(CafeDb db, IConfiguration config) : ControllerBase
{
    [HttpPut("me")]
    public async Task<IActionResult> UpdateMe(Staff input)
    {
        var id = Guid.Parse(User.FindFirstValue("sub")!);
        var staff = await db.Staff.FindAsync(id);
        if (staff is null) return NotFound();
        input.Id = id;
        db.Entry(staff).CurrentValues.SetValues(input);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("invoices")]
    public IActionResult Invoice(string name)
    {
        var path = Path.Combine(config["InvoiceFolder"]!, name);
        return System.IO.File.Exists(path) ? PhysicalFile(path, "application/pdf") : NotFound();
    }
}
