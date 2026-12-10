using FypManagement.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace FypManagement.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTimeOffset>()
            .HaveConversion<DateTimeOffsetToUtcTicksConverter>();
    }

    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<StudentProfile> Students => Set<StudentProfile>();
    public DbSet<AdvisorProfile> Advisors => Set<AdvisorProfile>();
    public DbSet<AcademicSession> AcademicSessions => Set<AcademicSession>();
    public DbSet<FypGroup> Groups => Set<FypGroup>();
    public DbSet<GroupMember> GroupMembers => Set<GroupMember>();
    public DbSet<GroupProposal> GroupProposals => Set<GroupProposal>();
    public DbSet<AdvisorAssignment> AdvisorAssignments => Set<AdvisorAssignment>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<OfficialDeadline> OfficialDeadlines => Set<OfficialDeadline>();
    public DbSet<Milestone> Milestones => Set<Milestone>();
    public DbSet<Submission> Submissions => Set<Submission>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<Evaluation> Evaluations => Set<Evaluation>();
    public DbSet<EvaluationScore> EvaluationScores => Set<EvaluationScore>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<GuidelineDocument> Guidelines => Set<GuidelineDocument>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<GroupInvitation> GroupInvitations => Set<GroupInvitation>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<AppUser>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.NormalizedEmail).IsUnique();
            entity.Property(x => x.Email).HasMaxLength(320);
            entity.Property(x => x.NormalizedEmail).HasMaxLength(320);
            entity.Property(x => x.Role).HasMaxLength(20);
        });
        model.Entity<StudentProfile>(entity =>
        {
            entity.HasIndex(x => x.UserId).IsUnique();
            entity.HasIndex(x => x.RegistrationNumber).IsUnique();
            entity.HasOne(x => x.User).WithOne(x => x.Student).HasForeignKey<StudentProfile>(x => x.UserId);
            entity.HasOne<AcademicSession>().WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<AdvisorProfile>(entity =>
        {
            entity.HasIndex(x => x.UserId).IsUnique();
            entity.HasOne(x => x.User).WithOne(x => x.Advisor).HasForeignKey<AdvisorProfile>(x => x.UserId);
        });
        model.Entity<AcademicSession>().HasIndex(x => x.Name).IsUnique();
        model.Entity<FypGroup>(entity =>
        {
            entity.HasIndex(x => x.Code).IsUnique();
            entity.HasIndex(x => new { x.SessionId, x.Status });
            entity.HasOne(x => x.Session).WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<GroupMember>(entity =>
        {
            entity.HasIndex(x => new { x.GroupId, x.StudentId }).IsUnique();
            entity.HasIndex(x => new { x.SessionId, x.StudentId }).IsUnique()
                .HasFilter("\"Status\" = 'active'");
            entity.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentId);
            entity.HasOne(x => x.Session).WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<GroupProposal>(entity =>
        {
            entity.HasIndex(x => x.ProposedById).IsUnique().HasFilter("\"Status\" = 'pending'");
            entity.HasOne<AcademicSession>().WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ProposedById).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ReviewedById).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<AdvisorAssignment>(entity =>
        {
            entity.HasIndex(x => x.GroupId).IsUnique().HasFilter("\"EndedAt\" IS NULL");
            entity.HasOne(x => x.Advisor).WithMany().HasForeignKey(x => x.AdvisorId);
            entity.HasOne(x => x.AssignedBy).WithMany().HasForeignKey(x => x.AssignedById);
        });
        model.Entity<Project>(entity =>
        {
            entity.HasIndex(x => x.GroupId).IsUnique();
            entity.HasOne(x => x.Group).WithOne(x => x.Project).HasForeignKey<Project>(x => x.GroupId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<OfficialDeadline>().HasOne(x => x.Session).WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Milestone>().HasOne(x => x.Project).WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Milestone>().HasIndex(x => new { x.ProjectId, x.DueDate });
        model.Entity<Submission>(entity =>
        {
            entity.HasIndex(x => new { x.ProjectId, x.Type, x.Version }).IsUnique();
            entity.HasOne(x => x.Project).WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.SubmittedBy).WithMany().HasForeignKey(x => x.SubmittedById).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<Review>(entity =>
        {
            entity.HasIndex(x => new { x.SubmissionId, x.ReviewedAt });
            entity.HasOne(x => x.Submission).WithMany().HasForeignKey(x => x.SubmissionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Advisor).WithMany().HasForeignKey(x => x.AdvisorId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<Evaluation>(entity =>
        {
            entity.HasIndex(x => x.ProjectId).IsUnique();
            entity.HasOne(x => x.Project).WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Advisor).WithMany().HasForeignKey(x => x.AdvisorId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<EvaluationScore>().HasIndex(x => new { x.EvaluationId, x.CriterionId }).IsUnique();
        model.Entity<Notification>(entity =>
        {
            entity.HasIndex(x => new { x.UserId, x.IsRead, x.CreatedAt });
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<AuditLog>(entity =>
        {
            entity.HasIndex(x => x.At);
            entity.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ActorId).OnDelete(DeleteBehavior.SetNull);
        });
        model.Entity<GroupInvitation>(entity =>
        {
            entity.HasIndex(x => new { x.FromStudentId, x.ToStudentId }).IsUnique();
            entity.HasOne<AppUser>().WithMany().HasForeignKey(x => x.FromStudentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ToStudentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<FypGroup>().WithMany().HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}

public sealed class DateTimeOffsetToUtcTicksConverter()
    : ValueConverter<DateTimeOffset, long>(
        value => value.UtcTicks,
        ticks => new DateTimeOffset(ticks, TimeSpan.Zero));
