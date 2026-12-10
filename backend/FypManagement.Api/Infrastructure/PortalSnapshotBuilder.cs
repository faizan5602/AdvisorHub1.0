using System.Security.Claims;
using System.Text.Json;
using FypManagement.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace FypManagement.Api.Infrastructure;

public static class PortalSnapshotBuilder
{
    public static async Task<object> BuildAsync(AppDbContext db, ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        var userId = Guid.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var role = principal.FindFirstValue(ClaimTypes.Role)!;
        var users = await db.Users.AsNoTracking().ToListAsync(cancellationToken);
        var studentProfiles = await db.Students.AsNoTracking().ToListAsync(cancellationToken);
        var advisorProfiles = await db.Advisors.AsNoTracking().ToListAsync(cancellationToken);
        var sessions = await db.AcademicSessions.AsNoTracking().ToListAsync(cancellationToken);

        var memberRows = await db.GroupMembers.AsNoTracking()
            .Where(m => m.Status == "active").ToListAsync(cancellationToken);
        var assignmentRows = await db.AdvisorAssignments.AsNoTracking().ToListAsync(cancellationToken);
        var groupRows = await db.Groups.AsNoTracking().ToListAsync(cancellationToken);
        var projectRows = await db.Projects.AsNoTracking().ToListAsync(cancellationToken);
        var proposalRows = await db.GroupProposals.AsNoTracking().ToListAsync(cancellationToken);

        var scopedGroupIds = role switch
        {
            "admin" => groupRows.Select(g => g.Id).ToHashSet(),
            "advisor" => assignmentRows.Where(a => a.AdvisorId == userId && a.EndedAt is null).Select(a => a.GroupId).ToHashSet(),
            _ => memberRows.Where(m => m.StudentId == userId).Select(m => m.GroupId).ToHashSet()
        };
        var scopedProjectIds = projectRows.Where(p => scopedGroupIds.Contains(p.GroupId)).Select(p => p.Id).ToHashSet();
        var proposals = proposalRows.Where(p =>
            role == "admin" ||
            (role == "student" && p.ProposedById == userId) ||
            (role == "student" && ReadIds(p.MemberIdsJson).Contains(userId))).ToList();
        var visibleUserIds = role == "admin"
            ? users.Select(u => u.Id).ToHashSet()
            : role == "advisor"
                ? memberRows.Where(m => scopedGroupIds.Contains(m.GroupId)).Select(m => m.StudentId).Append(userId).ToHashSet()
                : memberRows.Where(m => scopedGroupIds.Contains(m.GroupId)).Select(m => m.StudentId)
                    .Append(userId)
                    .Concat(assignmentRows.Where(a => scopedGroupIds.Contains(a.GroupId) && a.EndedAt is null).Select(a => a.AdvisorId))
                    .ToHashSet();

        var submissionRows = await db.Submissions.AsNoTracking().Where(s => scopedProjectIds.Contains(s.ProjectId)).ToListAsync(cancellationToken);
        var submissionIds = submissionRows.Select(s => s.Id).ToHashSet();
        var reviews = await db.Reviews.AsNoTracking().Where(r => submissionIds.Contains(r.SubmissionId)).ToListAsync(cancellationToken);
        var milestones = await db.Milestones.AsNoTracking().Where(m => scopedProjectIds.Contains(m.ProjectId)).ToListAsync(cancellationToken);
        var evaluationRows = await db.Evaluations.AsNoTracking().Include(e => e.Scores)
            .Where(e => scopedProjectIds.Contains(e.ProjectId) && (role != "student" || e.Status == "published"))
            .ToListAsync(cancellationToken);
        var notifications = await db.Notifications.AsNoTracking().Where(n => n.UserId == userId).ToListAsync(cancellationToken);
        var deadlines = role == "admin" || scopedGroupIds.Count > 0
            ? await db.OfficialDeadlines.AsNoTracking().ToListAsync(cancellationToken)
            : [];
        var guidelines = await db.Guidelines.AsNoTracking().Where(g => g.IsActive).ToListAsync(cancellationToken);
        var audit = role == "admin"
            ? await db.AuditLogs.AsNoTracking().OrderByDescending(a => a.At).Take(500).ToListAsync(cancellationToken)
            : [];
        var invitations = await db.GroupInvitations.AsNoTracking()
            .Where(i => i.FromStudentId == userId || i.ToStudentId == userId).ToListAsync(cancellationToken);

        var activeAssignments = assignmentRows.Where(a => a.EndedAt is null).ToDictionary(a => a.GroupId, a => a.AdvisorId);
        var currentStudents = studentProfiles.Where(s => visibleUserIds.Contains(s.UserId)).ToList();
        var currentAdvisors = advisorProfiles.Where(a => visibleUserIds.Contains(a.UserId)).ToList();
        var groups = groupRows.Where(g => scopedGroupIds.Contains(g.Id)).ToList();

        return new
        {
            students = currentStudents.Select(s =>
            {
                var u = users.FirstOrDefault(x => x.Id == s.UserId);
                var activeMember = memberRows.FirstOrDefault(m => m.StudentId == s.UserId && scopedGroupIds.Contains(m.GroupId));
                return new
                {
                    id = s.UserId,
                    regNo = s.RegistrationNumber,
                    name = u?.FullName ?? "",
                    email = u?.Email ?? "",
                    program = s.Program,
                    semester = s.Semester,
                    sessionId = s.SessionId,
                    groupId = activeMember?.GroupId,
                    status = u?.IsActive == true ? "active" : "inactive"
                };
            }),
            advisors = currentAdvisors.Select(a =>
            {
                var u = users.FirstOrDefault(x => x.Id == a.UserId);
                return new
                {
                    id = a.UserId,
                    name = u?.FullName ?? "",
                    email = u?.Email ?? "",
                    designation = a.Designation,
                    department = a.Department,
                    specialization = a.Specialization,
                    maxGroups = a.MaxGroups,
                    status = u?.IsActive == true ? "active" : "on-leave"
                };
            }),
            groups = groups.Select(g => new
            {
                id = g.Id,
                code = g.Code,
                name = g.Name,
                sessionId = g.SessionId,
                memberIds = memberRows.Where(m => m.GroupId == g.Id).Select(m => m.StudentId),
                advisorId = activeAssignments.TryGetValue(g.Id, out var advisorId) ? advisorId : (Guid?)null,
                origin = g.Origin,
                status = g.Status,
                createdAt = g.CreatedAt
            }),
            proposals = proposals.Select(p => new
            {
                id = p.Id,
                title = p.Title,
                domain = p.Domain,
                summary = p.Summary,
                objectives = ReadStrings(p.ObjectivesJson),
                sessionId = p.SessionId,
                proposedById = p.ProposedById,
                memberIds = ReadIds(p.MemberIdsJson),
                status = p.Status,
                submittedAt = p.SubmittedAt,
                reviewedAt = p.ReviewedAt,
                reviewNote = p.ReviewNote
            }),
            projects = projectRows.Where(p => scopedProjectIds.Contains(p.Id)).Select(p => new
            {
                id = p.Id,
                groupId = p.GroupId,
                title = p.Title,
                domain = p.Domain,
                description = p.Description,
                objectives = ReadStrings(p.ObjectivesJson),
                stage = p.Stage,
                updatedAt = p.UpdatedAt
            }),
            submissions = submissionRows.Select(s =>
            {
                var project = projectRows.First(p => p.Id == s.ProjectId);
                var extension = Path.GetExtension(s.FileName).TrimStart('.').ToLowerInvariant();
                return new
                {
                    id = s.Id,
                    groupId = project.GroupId,
                    type = s.Type,
                    version = s.Version,
                    fileName = s.FileName,
                    fileType = extension,
                    fileSizeKB = (int)Math.Ceiling(s.FileSize / 1024d),
                    note = s.Note,
                    submittedById = s.SubmittedById,
                    submittedAt = s.SubmittedAt,
                    status = s.Status,
                    feedback = reviews.Where(r => r.SubmissionId == s.Id).Select(r => new
                    {
                        id = r.Id,
                        advisorId = r.AdvisorId,
                        action = r.Decision,
                        comment = r.Comment,
                        createdAt = r.ReviewedAt
                    })
                };
            }),
            milestones = milestones.Select(m =>
            {
                var project = projectRows.First(p => p.Id == m.ProjectId);
                return new
                {
                    id = m.Id,
                    groupId = project.GroupId,
                    title = m.Title,
                    description = m.Description,
                    dueDate = m.DueDate,
                    createdByRole = m.CreatedByRole,
                    status = m.Status,
                    completedAt = m.CompletedAt
                };
            }),
            evaluations = evaluationRows.Select(e =>
            {
                var project = projectRows.First(p => p.Id == e.ProjectId);
                return new
                {
                    id = e.Id,
                    groupId = project.GroupId,
                    advisorId = e.AdvisorId,
                    scores = e.Scores.ToDictionary(s => s.CriterionId, s => s.AwardedMarks),
                    total = e.Scores.Sum(s => s.AwardedMarks),
                    maxTotal = e.Scores.Sum(s => s.MaximumMarks),
                    remarks = e.Remarks,
                    status = e.Status,
                    submittedAt = e.SubmittedAt,
                    publishedAt = e.PublishedAt
                };
            }),
            assignments = assignmentRows.Where(a => scopedGroupIds.Contains(a.GroupId)).Select(a => new
            {
                id = a.Id,
                groupId = a.GroupId,
                advisorId = a.AdvisorId,
                assignedBy = a.AssignedById,
                assignedAt = a.AssignedAt,
                endedAt = a.EndedAt,
                reason = a.Reason
            }),
            sessions = sessions.Where(s => role == "admin" || groups.Any(g => g.SessionId == s.Id) ||
                proposals.Any(p => p.SessionId == s.Id)).Select(s => new
            {
                id = s.Id,
                name = s.Name,
                startDate = s.StartDate.ToString("yyyy-MM-dd"),
                endDate = s.EndDate.ToString("yyyy-MM-dd"),
                status = s.Status
            }),
            deadlines = deadlines.Select(d => new
            {
                id = d.Id,
                sessionId = d.SessionId,
                type = d.Type,
                title = d.Title,
                dueDate = d.DueDate,
                description = d.Description
            }),
            guidelines = guidelines.Select(g => new
            {
                id = g.Id,
                title = g.Title,
                category = g.Category,
                content = g.Content,
                updatedAt = g.UpdatedAt
            }),
            notifications = notifications.Select(n => new
            {
                id = n.Id,
                userId = n.UserId,
                title = n.Title,
                body = n.Message,
                type = n.Type,
                read = n.IsRead,
                createdAt = n.CreatedAt
            }),
            audit = audit.Select(a => new
            {
                id = a.Id,
                actorName = a.ActorName,
                actorRole = a.ActorRole,
                action = a.Action,
                entity = a.Entity,
                details = a.Details,
                at = a.At
            }),
            invites = invitations.Select(i => new
            {
                id = i.Id,
                fromStudentId = i.FromStudentId,
                toStudentId = i.ToStudentId,
                groupId = i.GroupId,
                context = i.Context,
                createdAt = i.CreatedAt
            })
        };
    }

    private static Guid[] ReadIds(string json)
    {
        try { return JsonSerializer.Deserialize<Guid[]>(json) ?? []; }
        catch (JsonException) { return []; }
    }

    private static string[] ReadStrings(string json)
    {
        try { return JsonSerializer.Deserialize<string[]>(json) ?? []; }
        catch (JsonException) { return []; }
    }
}
