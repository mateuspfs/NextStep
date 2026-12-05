using System;

namespace NextStep.Domain.Entities;

public class StoreProduct
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int Cost { get; set; }
    public string ImageUrl { get; set; } = string.Empty;
    public string Category { get; set; } = "Kits & Vestuário";
    public int Stock { get; set; } = 10;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
