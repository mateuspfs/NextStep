using System;

namespace NextStep.Domain.Entities;

public enum StoreRedemptionStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2
}

public class StoreRedemption
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? ProductId { get; set; }
    public StoreProduct? Product { get; set; }
    public string ProductTitle { get; set; } = string.Empty;
    public string ProductDescription { get; set; } = string.Empty;
    public string ProductImageUrl { get; set; } = string.Empty;
    public int Cost { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public StoreRedemptionStatus Status { get; set; } = StoreRedemptionStatus.Pending;
    public string? RejectionReason { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
