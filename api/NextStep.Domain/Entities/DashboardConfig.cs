using System;

namespace NextStep.Domain.Entities;

public class DashboardConfig
{
    public int Id { get; set; }
    public string? FeaturedProcessId { get; set; }
    public string? MainProcessIdsJson { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
