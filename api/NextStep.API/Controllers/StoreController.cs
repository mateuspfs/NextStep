using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NextStep.Application.Interfaces.Services;
using NextStep.Domain.Entities;
using NextStep.Infrastructure.Data;

namespace NextStep.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class StoreController : ControllerBase
{
    private readonly NextStepDbContext _context;
    private readonly IUserStatsService _userStatsService;

    public StoreController(NextStepDbContext context, IUserStatsService userStatsService)
    {
        _context = context;
        _userStatsService = userStatsService;
    }

    private async Task EnsureDefaultProductsSeededAsync()
    {
        if (await _context.StoreProducts.AnyAsync())
            return;

        var defaults = new List<StoreProduct>
        {
            new()
            {
                Id = Guid.NewGuid(),
                Title = "Kit Onboarding Premium NextStep",
                Description = "Mochila executiva impermeável, caderno inteligente e garrafa térmica inox com gravação a laser.",
                Cost = 800,
                ImageUrl = "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=600&q=80",
                Category = "Kits & Vestuário",
                Stock = 15,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            },
            new()
            {
                Id = Guid.NewGuid(),
                Title = "Headset Bluetooth Noise Cancelling",
                Description = "Fone supra-auricular sem fio com cancelamento ativo de ruído para máxima concentração no trabalho.",
                Cost = 2200,
                ImageUrl = "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80",
                Category = "Tecnologia",
                Stock = 5,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            },
            new()
            {
                Id = Guid.NewGuid(),
                Title = "Vale-Curso / Certificação Técnica",
                Description = "Subsídio integral para certificação oficial AWS, Microsoft Azure ou curso de especialização à sua escolha.",
                Cost = 1500,
                ImageUrl = "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=600&q=80",
                Category = "Educação",
                Stock = 20,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            },
            new()
            {
                Id = Guid.NewGuid(),
                Title = "Day-Off de Aniversário Estendido",
                Description = "Um dia extra de folga remunerada para aproveitar com a família (mediante alinhamento com a liderança).",
                Cost = 3000,
                ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80",
                Category = "Experiências",
                Stock = 10,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            },
            new()
            {
                Id = Guid.NewGuid(),
                Title = "Vale Gastronômico / Gift Card R$ 150",
                Description = "Crédito digital para utilização em aplicativos de delivery, cafeterias parceiras ou livrarias.",
                Cost = 1000,
                ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80",
                Category = "Experiências",
                Stock = 25,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            }
        };

        await _context.StoreProducts.AddRangeAsync(defaults);
        await _context.SaveChangesAsync();
    }

    [HttpGet("products")]
    [AllowAnonymous]
    public async Task<IActionResult> GetProducts()
    {
        await EnsureDefaultProductsSeededAsync();

        var products = await _context.StoreProducts
            .AsNoTracking()
            .Where(p => p.IsActive)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync();

        return Ok(products.Select(MapProduct));
    }

    [HttpPost("products")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateProduct([FromBody] UpsertStoreProductRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
            return BadRequest(new { message = "O título do benefício é obrigatório." });

        var product = new StoreProduct
        {
            Id = Guid.NewGuid(),
            Title = request.Title.Trim(),
            Description = (request.Description ?? string.Empty).Trim(),
            Cost = Math.Max(0, request.Cost),
            ImageUrl = (request.ImageUrl ?? string.Empty).Trim(),
            Category = string.IsNullOrWhiteSpace(request.Category) ? "Kits & Vestuário" : request.Category.Trim(),
            Stock = Math.Max(0, request.Stock > 0 ? request.Stock : 10),
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        await _context.StoreProducts.AddAsync(product);
        await _context.SaveChangesAsync();

        return Ok(MapProduct(product));
    }

    [HttpPut("products/{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateProduct(Guid id, [FromBody] UpsertStoreProductRequest request)
    {
        var product = await _context.StoreProducts.FindAsync(id);
        if (product == null) return NotFound(new { message = "Produto não encontrado." });

        if (!string.IsNullOrWhiteSpace(request.Title)) product.Title = request.Title.Trim();
        if (request.Description != null) product.Description = request.Description.Trim();
        if (request.Cost >= 0) product.Cost = request.Cost;
        if (request.ImageUrl != null) product.ImageUrl = request.ImageUrl.Trim();
        if (!string.IsNullOrWhiteSpace(request.Category)) product.Category = request.Category.Trim();
        if (request.Stock >= 0) product.Stock = request.Stock;
        product.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(MapProduct(product));
    }

    [HttpDelete("products/{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteProduct(Guid id)
    {
        var product = await _context.StoreProducts.FindAsync(id);
        if (product == null) return NotFound(new { message = "Produto não encontrado." });

        _context.StoreProducts.Remove(product);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("redemptions")]
    [Authorize]
    public async Task<IActionResult> GetRedemptions()
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId))
            return Unauthorized();

        var isAdmin = User.IsInRole("Admin");

        var query = _context.StoreRedemptions
            .AsNoTracking()
            .Include(r => r.User)
            .AsQueryable();

        if (!isAdmin)
        {
            query = query.Where(r => r.UserId == userId);
        }

        var list = await query
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        return Ok(list.Select(MapRedemption));
    }

    [HttpPost("redemptions")]
    [Authorize]
    public async Task<IActionResult> CreateRedemption([FromBody] CreateStoreRedemptionRequest request)
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId))
            return Unauthorized();

        var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null) return Unauthorized();

        if (user.Role == UserRole.Admin)
            return BadRequest(new { message = "Administradores não realizam resgates na Loja NexP." });

        var hasPending = await _context.StoreRedemptions
            .AnyAsync(r => r.UserId == userId && r.Status == StoreRedemptionStatus.Pending);

        if (hasPending)
            return BadRequest(new { message = "Você já possui 1 pedido de benefício aguardando aprovação da liderança." });

        StoreProduct? product = null;
        if (request.ProductId.HasValue)
        {
            product = await _context.StoreProducts.FirstOrDefaultAsync(p => p.Id == request.ProductId.Value);
        }

        var title = product?.Title ?? request.ProductTitle?.Trim();
        var cost = product?.Cost ?? request.Cost;
        if (string.IsNullOrWhiteSpace(title) || cost <= 0)
            return BadRequest(new { message = "Benefício inválido." });

        var stats = await _context.UserStats.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId);
        var currentPoints = Math.Max(user.NexPoints, stats?.TotalXp ?? 0);

        if (currentPoints < cost)
            return BadRequest(new { message = $"Saldo insuficiente. Este benefício requer {cost} NexP (seu saldo atual: {currentPoints} NexP)." });

        var redemption = new StoreRedemption
        {
            Id = Guid.NewGuid(),
            ProductId = product?.Id,
            ProductTitle = title,
            ProductDescription = product?.Description ?? request.ProductDescription ?? string.Empty,
            ProductImageUrl = product?.ImageUrl ?? request.ProductImageUrl ?? string.Empty,
            Cost = cost,
            UserId = userId,
            User = user,
            Status = StoreRedemptionStatus.Pending,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        await _context.StoreRedemptions.AddAsync(redemption);
        await _context.SaveChangesAsync();

        return Ok(MapRedemption(redemption));
    }

    [HttpPost("redemptions/{id:guid}/approve")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ApproveRedemption(Guid id)
    {
        var redemption = await _context.StoreRedemptions
            .Include(r => r.User)
            .Include(r => r.Product)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (redemption == null) return NotFound(new { message = "Solicitação de resgate não encontrada." });
        if (redemption.Status != StoreRedemptionStatus.Pending)
            return BadRequest(new { message = "Esta solicitação já foi processada." });

        redemption.Status = StoreRedemptionStatus.Approved;
        redemption.RejectionReason = null;
        redemption.UpdatedAt = DateTime.UtcNow;

        if (redemption.Product != null && redemption.Product.Stock > 0)
        {
            redemption.Product.Stock -= 1;
            redemption.Product.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();

        if (redemption.Cost > 0)
        {
            await _userStatsService.AddXpAsync(redemption.UserId, -Math.Abs(redemption.Cost));
        }

        return Ok(MapRedemption(redemption));
    }

    [HttpPost("redemptions/{id:guid}/reject")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> RejectRedemption(Guid id, [FromBody] RejectStoreRedemptionRequest? request = null)
    {
        var redemption = await _context.StoreRedemptions
            .Include(r => r.User)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (redemption == null) return NotFound(new { message = "Solicitação de resgate não encontrada." });
        if (redemption.Status != StoreRedemptionStatus.Pending)
            return BadRequest(new { message = "Esta solicitação já foi processada." });

        var reason = request?.Reason?.Trim();
        if (string.IsNullOrWhiteSpace(reason))
            return BadRequest(new { message = "Informe o motivo da reprovação." });

        redemption.Status = StoreRedemptionStatus.Rejected;
        redemption.RejectionReason = reason;
        redemption.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(MapRedemption(redemption));
    }

    private static object MapProduct(StoreProduct p) => new
    {
        id = p.Id.ToString(),
        title = p.Title,
        description = p.Description,
        cost = p.Cost,
        imageUrl = p.ImageUrl,
        category = p.Category,
        stock = p.Stock,
        createdAt = p.CreatedAt
    };

    private static object MapRedemption(StoreRedemption r) => new
    {
        id = r.Id.ToString(),
        productId = r.ProductId?.ToString() ?? string.Empty,
        productTitle = r.ProductTitle,
        productDescription = r.ProductDescription,
        productImageUrl = r.ProductImageUrl,
        cost = r.Cost,
        userId = r.UserId.ToString(),
        userName = r.User?.FullName ?? "Colaborador",
        userEmail = r.User?.Email ?? string.Empty,
        userPhoto = r.User?.PhotoUrl,
        userPoints = r.User?.NexPoints ?? 0,
        status = r.Status.ToString(),
        rejectionReason = r.RejectionReason,
        createdAt = r.CreatedAt,
        updatedAt = r.UpdatedAt
    };
}

public class UpsertStoreProductRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int Cost { get; set; }
    public string? ImageUrl { get; set; }
    public string? Category { get; set; }
    public int Stock { get; set; } = 10;
}

public class CreateStoreRedemptionRequest
{
    public Guid? ProductId { get; set; }
    public string? ProductTitle { get; set; }
    public string? ProductDescription { get; set; }
    public string? ProductImageUrl { get; set; }
    public int Cost { get; set; }
}

public class RejectStoreRedemptionRequest
{
    public string? Reason { get; set; }
}
