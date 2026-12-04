using System;

namespace NextStep.Domain.Entities;

public class NotificationRead
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public string NotificationId { get; set; } = string.Empty;
    public bool IsRead { get; set; } = true;
    public DateTime ReadAt { get; set; } = DateTime.UtcNow;
}
