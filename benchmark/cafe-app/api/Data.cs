using Microsoft.EntityFrameworkCore;

namespace CafeApi;

public class Staff
{
    public Guid Id { get; set; }
    public Guid CafeId { get; set; }
    public string DisplayName { get; set; } = "";
    public string Role { get; set; } = "staff";
}

public class Product
{
    public Guid Id { get; set; }
    public Guid CafeId { get; set; }
    public string Name { get; set; } = "";
    public decimal Price { get; set; }
}

public class CafeDb(DbContextOptions<CafeDb> options) : DbContext(options)
{
    public DbSet<Staff> Staff => Set<Staff>();
    public DbSet<Product> Products => Set<Product>();
}
