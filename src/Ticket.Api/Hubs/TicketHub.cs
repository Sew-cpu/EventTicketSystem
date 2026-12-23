using Microsoft.AspNetCore.SignalR;

namespace Ticket.Api.Hubs;

public sealed class TicketHub(ILogger<TicketHub> logger) : Hub
{
    public static string GetUserGroupName(string userId) => $"user:{userId.Trim()}";

    public async Task JoinUserGroup(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return;

        var groupName = GetUserGroupName(userId);
        await Groups.AddToGroupAsync(Context.ConnectionId, groupName);
        logger.LogInformation("SignalR connection {ConnectionId} joined group {GroupName}", Context.ConnectionId, groupName);
    }

    public async Task LeaveUserGroup(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return;

        var groupName = GetUserGroupName(userId);
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, groupName);
        logger.LogInformation("SignalR connection {ConnectionId} left group {GroupName}", Context.ConnectionId, groupName);
    }
}
