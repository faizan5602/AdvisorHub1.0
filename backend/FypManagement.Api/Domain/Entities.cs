namespace FypManagement.Api.Domain;

public sealed class AppUser
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string FullName { get; set; } = "";
    public string Email { get; set; } = "";
    public string NormalizedEmail { get; set; } = "";
    public string Role { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public StudentProfile? Student { get; set; }
    public AdvisorProfile? Advisor { get; set; }
}

public sealed class StudentProfile
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public string RegistrationNumber { get; set; } = "";
    public string Program { get; set; } = "";
    public int Semester { get; set; }
    public string Department { get; set; } = "";
    public Guid SessionId { get; set; }
}

public sealed class AdvisorProfile
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public string Designation { get; set; } = "";
    public string Department { get; set; } = "";
    public string Specialization { get; set; } = "";
    public int MaxGroups { get; set; } = 3;
}

public sealed class AcademicSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public string Status { get; set; } = "upcoming";
}

public sealed class FypGroup
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SessionId { get; set; }
    public AcademicSession Session { get; set; } = null!;
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string Origin { get; set; } = "admin";
    public string Status { get; set; } = "active";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public ICollection<GroupMember> Members { get; set; } = new List<GroupMember>();
    public ICollection<AdvisorAssignment> Assignments { get; set; } = new List<AdvisorAssignment>();
    public Project? Project { get; set; }
}

public sealed class GroupMember
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GroupId { get; set; }
    public FypGroup Group { get; set; } = null!;
    public Guid SessionId { get; set; }
    public AcademicSession Session { get; set; } = null!;
    public Guid StudentId { get; set; }
    public AppUser Student { get; set; } = null!;
    public string Status { get; set; } = "active";
    public DateTimeOffset JoinedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? RemovedAt { get; set; }
}

public sealed class GroupProposal
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SessionId { get; set; }
    public Guid ProposedById { get; set; }
    public string Title { get; set; } = "";
    public string Domain { get; set; } = "";
    public string Summary { get; set; } = "";
    public string ObjectivesJson { get; set; } = "[]";
    public string MemberIdsJson { get; set; } = "[]";
    public string Status { get; set; } = "pending";
    public DateTimeOffset SubmittedAt { get; set; } = DateTimeOffset.UtcNow;
    public Guid? ReviewedById { get; set; }
    public DateTimeOffset? ReviewedAt { get; set; }
    public string? ReviewNote { get; set; }
}

public sealed class AdvisorAssignment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GroupId { get; set; }
    public FypGroup Group { get; set; } = null!;
    public Guid AdvisorId { get; set; }
    public AppUser Advisor { get; set; } = null!;
    public Guid AssignedById { get; set; }
    public AppUser AssignedBy { get; set; } = null!;
    public DateTimeOffset AssignedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? EndedAt { get; set; }
    public string? Reason { get; set; }
}

public sealed class Project
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GroupId { get; set; }
    public FypGroup Group { get; set; } = null!;
    public string Title { get; set; } = "";
    public string Domain { get; set; } = "";
    public string Description { get; set; } = "";
    public string ObjectivesJson { get; set; } = "[]";
    public string Methodology { get; set; } = "";
    public string Stage { get; set; } = "proposal";
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class OfficialDeadline
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SessionId { get; set; }
    public AcademicSession Session { get; set; } = null!;
    public string Type { get; set; } = "";
    public string Title { get; set; } = "";
    public DateTimeOffset DueDate { get; set; }
    public string Description { get; set; } = "";
}

public sealed class Milestone
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjectId { get; set; }
    public Project Project { get; set; } = null!;
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public DateTimeOffset DueDate { get; set; }
    public string CreatedByRole { get; set; } = "advisor";
    public string Status { get; set; } = "upcoming";
    public DateTimeOffset? CompletedAt { get; set; }
}

public sealed class Submission
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjectId { get; set; }
    public Project Project { get; set; } = null!;
    public Guid SubmittedById { get; set; }
    public AppUser SubmittedBy { get; set; } = null!;
    public string Type { get; set; } = "";
    public int Version { get; set; }
    public string StorageKey { get; set; } = "";
    public string FileName { get; set; } = "";
    public string ContentType { get; set; } = "";
    public long FileSize { get; set; }
    public string Note { get; set; } = "";
    public string Status { get; set; } = "pending-review";
    public DateTimeOffset SubmittedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Review
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SubmissionId { get; set; }
    public Submission Submission { get; set; } = null!;
    public Guid AdvisorId { get; set; }
    public AppUser Advisor { get; set; } = null!;
    public string Decision { get; set; } = "";
    public string Comment { get; set; } = "";
    public DateTimeOffset ReviewedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Evaluation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjectId { get; set; }
    public Project Project { get; set; } = null!;
    public Guid AdvisorId { get; set; }
    public AppUser Advisor { get; set; } = null!;
    public string Status { get; set; } = "draft";
    public string Remarks { get; set; } = "";
    public DateTimeOffset? SubmittedAt { get; set; }
    public DateTimeOffset? PublishedAt { get; set; }
    public ICollection<EvaluationScore> Scores { get; set; } = new List<EvaluationScore>();
}

public sealed class EvaluationScore
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid EvaluationId { get; set; }
    public Evaluation Evaluation { get; set; } = null!;
    public string CriterionId { get; set; } = "";
    public string CriterionName { get; set; } = "";
    public int MaximumMarks { get; set; }
    public int AwardedMarks { get; set; }
    public string Comments { get; set; } = "";
}

public sealed class Notification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public string Title { get; set; } = "";
    public string Message { get; set; } = "";
    public string Type { get; set; } = "info";
    public bool IsRead { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class GuidelineDocument
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = "";
    public string Category { get; set; } = "General";
    public string Content { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class AuditLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? ActorId { get; set; }
    public string ActorName { get; set; } = "";
    public string ActorRole { get; set; } = "";
    public string Action { get; set; } = "";
    public string Entity { get; set; } = "";
    public string Details { get; set; } = "";
    public DateTimeOffset At { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class GroupInvitation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid FromStudentId { get; set; }
    public Guid ToStudentId { get; set; }
    public Guid? GroupId { get; set; }
    public string Context { get; set; } = "proposal-draft";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
