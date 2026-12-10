using System.IO.Compression;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using FypManagement.Api.Data;
using FypManagement.Api.Domain;
using FypManagement.Api.Infrastructure;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using System.Threading.RateLimiting;

DotEnv.Load();

var builder = WebApplication.CreateBuilder(args);
var databaseDirectory = Path.Combine(builder.Environment.ContentRootPath, "App_Data");
Directory.CreateDirectory(databaseDirectory);
var databasePath = Path.Combine(databaseDirectory, "fyp-management.db");
builder.Services.AddDbContext<AppDbContext>(options => options.UseSqlite($"Data Source={databasePath}"));
builder.Services.AddScoped<IPasswordHasher<AppUser>, PasswordHasher<AppUser>>();
builder.Services.AddHttpContextAccessor();

var allowedOrigins = (builder.Configuration["Cors:AllowedOrigins"] ?? "http://localhost:3000")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

builder.Services
    .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "fypms.session";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = builder.Environment.IsDevelopment() ? SameSiteMode.Lax : SameSiteMode.None;
        options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
            ? CookieSecurePolicy.SameAsRequest
            : CookieSecurePolicy.Always;
        options.SlidingExpiration = true;
        options.ExpireTimeSpan = TimeSpan.FromHours(8);
        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.AddFixedWindowLimiter("auth", limiter =>
    {
        limiter.PermitLimit = 8;
        limiter.Window = TimeSpan.FromMinutes(1);
        limiter.QueueLimit = 0;
    });
    options.AddFixedWindowLimiter("assistant", limiter =>
    {
        limiter.PermitLimit = 20;
        limiter.Window = TimeSpan.FromMinutes(1);
        limiter.QueueLimit = 0;
    });
});
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
    options.MultipartBodyLengthLimit = 11 * 1024 * 1024);

var app = builder.Build();
if (app.Environment.IsDevelopment())
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();

    var configuration = scope.ServiceProvider.GetRequiredService<IConfiguration>();
    var email = configuration["DevelopmentAdmin:Email"];
    var password = configuration["DevelopmentAdmin:Password"];
    if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        throw new InvalidOperationException("Configure DevelopmentAdmin:Email and DevelopmentAdmin:Password for the development admin account.");

    var normalizedEmail = NormalizeEmail(email);
    if (!await db.Users.AnyAsync(user => user.NormalizedEmail == normalizedEmail))
    {
        var seededAdmin = new AppUser
        {
            FullName = "Development Admin",
            Email = email.Trim(),
            NormalizedEmail = normalizedEmail,
            Role = "admin"
        };
        seededAdmin.PasswordHash = scope.ServiceProvider
            .GetRequiredService<IPasswordHasher<AppUser>>()
            .HashPassword(seededAdmin, password);
        db.Users.Add(seededAdmin);
        await db.SaveChangesAsync();
    }
}

app.UseExceptionHandler(errorApp => errorApp.Run(async context =>
{
    var error = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
    context.Response.StatusCode = StatusCodes.Status500InternalServerError;
    await Results.Problem(
        title: "An unexpected server error occurred.",
        statusCode: StatusCodes.Status500InternalServerError).ExecuteAsync(context);
    if (error is not null)
        context.RequestServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger("UnhandledException").LogError(error, "Unhandled API request failure");
}));
app.UseCors();
app.Use(async (context, next) =>
{
    var method = context.Request.Method;
    if (context.Request.Path.StartsWithSegments("/api") &&
        method is not ("GET" or "HEAD" or "OPTIONS"))
    {
        var origin = context.Request.Headers.Origin.ToString().TrimEnd('/');
        if (origin.Length == 0 || !allowedOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await Results.Problem(title: "Request origin is not allowed.", statusCode: 403).ExecuteAsync(context);
            return;
        }
    }

    await next();
});
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/health", async (AppDbContext db, ILogger<Program> logger, CancellationToken ct) =>
{
    try
    {
        await db.Database.OpenConnectionAsync(ct);
        await db.Database.CloseConnectionAsync();
        return Results.Ok(new { ok = true, database = "connected" });
    }
    catch (Exception exception)
    {
        logger.LogWarning(exception, "Database health check failed");
        return Results.Json(new { ok = false, database = "unavailable" }, statusCode: 503);
    }
});

var auth = app.MapGroup("/api/auth");
auth.MapPost("/bootstrap", async (BootstrapRequest request, AppDbContext db,
    IPasswordHasher<AppUser> hasher, IConfiguration config, CancellationToken ct) =>
{
    var expected = config["AdminBootstrap:Key"];
    if (string.IsNullOrWhiteSpace(expected) || !FixedEquals(expected, request.BootstrapKey))
        return Results.Unauthorized();
    if (string.IsNullOrWhiteSpace(request.Name) || !ValidEmail(request.Email) || request.Password.Length < 12)
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["credentials"] = ["Name, a valid email, and a password of at least 12 characters are required."]
        });
    if (await db.Users.AnyAsync(ct))
        return Results.Conflict(new { error = "Initial administrator setup has already been completed." });

    var user = new AppUser
    {
        FullName = request.Name.Trim(),
        Email = request.Email.Trim(),
        NormalizedEmail = NormalizeEmail(request.Email),
        Role = "admin"
    };
    user.PasswordHash = hasher.HashPassword(user, request.Password);
    db.Users.Add(user);
    AddAuditForUser(db, user, "Bootstrapped administrator", "User", user.Id.ToString(), "Initial administrator created.");
    await db.SaveChangesAsync(ct);
    return Results.Created("/api/auth/me", PublicUser(user));
}).AllowAnonymous().RequireRateLimiting("auth");

auth.MapPost("/login", async (LoginRequest request, AppDbContext db, IPasswordHasher<AppUser> hasher,
    HttpContext context, CancellationToken ct) =>
{
    var normalizedEmail = NormalizeEmail(request.Email);
    var user = await db.Users.SingleOrDefaultAsync(
        x => x.NormalizedEmail == normalizedEmail, ct);
    if (user is null || !user.IsActive ||
        hasher.VerifyHashedPassword(user, user.PasswordHash, request.Password) == PasswordVerificationResult.Failed)
        return Results.Unauthorized();

    var claims = new[]
    {
        new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
        new Claim(ClaimTypes.Name, user.FullName),
        new Claim(ClaimTypes.Email, user.Email),
        new Claim(ClaimTypes.Role, user.Role)
    };
    await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,
        new ClaimsPrincipal(new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme)));
    return Results.Ok(PublicUser(user));
}).AllowAnonymous().RequireRateLimiting("auth");

auth.MapGet("/me", async (ClaimsPrincipal principal, AppDbContext db, CancellationToken ct) =>
{
    var id = UserId(principal);
    var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.IsActive, ct);
    return user is null ? Results.Unauthorized() : Results.Ok(PublicUser(user));
}).RequireAuthorization();

auth.MapPost("/logout", async (HttpContext context) =>
{
    await context.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
    return Results.NoContent();
}).RequireAuthorization();

var portal = app.MapGroup("/api/portal").RequireAuthorization();
portal.MapGet("/bootstrap", (ClaimsPrincipal user, AppDbContext db, CancellationToken ct) =>
    PortalSnapshotBuilder.BuildAsync(db, user, ct));

var admin = app.MapGroup("/api/admin").RequireAuthorization().RequireAuthorization(new Microsoft.AspNetCore.Authorization.AuthorizeAttribute { Roles = "admin" });

admin.MapGet("/students", async (int? page, int? pageSize, AppDbContext db, CancellationToken ct) =>
{
    var size = Math.Clamp(pageSize ?? 50, 1, 200);
    var currentPage = Math.Max(page ?? 1, 1);
    var query = db.Students.AsNoTracking().Include(s => s.User).OrderBy(s => s.RegistrationNumber);
    var total = await query.CountAsync(ct);
    var items = await query.Skip((currentPage - 1) * size).Take(size).ToListAsync(ct);
    return Results.Ok(new
    {
        items = items.Select(s => new { id = s.UserId, regNo = s.RegistrationNumber, name = s.User.FullName, email = s.User.Email, program = s.Program, semester = s.Semester, status = s.User.IsActive ? "active" : "inactive" }),
        page = currentPage,
        pageSize = size,
        total
    });
});
admin.MapPost("/students", async (AccountStudentRequest request, AppDbContext db,
    IPasswordHasher<AppUser> hasher, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (!ValidStudent(request) || request.Password.Length < 12)
        return Validation("student", "Valid name, email, registration number, semester, and an initial password of at least 12 characters are required.");
    var regNo = request.RegNo.Trim().ToUpperInvariant();
    var email = NormalizeEmail(request.Email);
    if (await db.Users.AnyAsync(x => x.NormalizedEmail == email, ct) ||
        await db.Students.AnyAsync(x => x.RegistrationNumber == regNo, ct))
        return Results.Conflict(new { error = "Email or registration number already exists." });

    var session = await db.AcademicSessions.SingleOrDefaultAsync(x => x.Status == "active", ct);
    if (session is null) return Validation("session", "Create an active academic session before adding students.");
    var user = new AppUser { FullName = request.Name.Trim(), Email = request.Email.Trim(), NormalizedEmail = email, Role = "student" };
    user.PasswordHash = hasher.HashPassword(user, request.Password);
    user.Student = new StudentProfile
    {
        RegistrationNumber = regNo,
        Program = request.Program.Trim(),
        Semester = request.Semester,
        Department = request.Department.Trim(),
        SessionId = session.Id
    };
    db.Users.Add(user);
    AddAudit(db, actor, "Created student", "Student", user.Id.ToString(), $"Created student profile {regNo}.");
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/admin/students/{user.Id}", new { id = user.Id, regNo, name = user.FullName, email = user.Email, program = user.Student.Program, semester = user.Student.Semester, sessionId = session.Id, groupId = (Guid?)null, status = "active" });
});
admin.MapPatch("/students/{id:guid}", async (Guid id, StudentPatch request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var profile = await db.Students.Include(s => s.User).SingleOrDefaultAsync(s => s.UserId == id, ct);
    if (profile is null) return Results.NotFound();
    if (request.Email is not null && !ValidEmail(request.Email)) return Validation("email", "Enter a valid email address.");
    if (request.Semester is < 1 or > 12) return Validation("semester", "Semester must be between 1 and 12.");
    if (request.RegNo is not null)
    {
        var normalized = request.RegNo.Trim().ToUpperInvariant();
        if (!System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^[A-Z]{2}\d{2}-[A-Z]{2,4}-\d{3}$"))
            return Validation("regNo", "Registration number format is invalid.");
        if (await db.Students.AnyAsync(s => s.UserId != id && s.RegistrationNumber == normalized, ct))
            return Results.Conflict(new { error = "Registration number already exists." });
        profile.RegistrationNumber = normalized;
    }
    if (request.Name is not null) profile.User.FullName = request.Name.Trim();
    if (request.Email is not null) { profile.User.Email = request.Email.Trim(); profile.User.NormalizedEmail = NormalizeEmail(request.Email); }
    if (request.Program is not null) profile.Program = request.Program.Trim();
    if (request.Semester.HasValue) profile.Semester = request.Semester.Value;
    if (request.IsActive.HasValue) profile.User.IsActive = request.IsActive.Value;
    AddAudit(db, actor, "Updated student", "Student", id.ToString(), "Student profile updated.");
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
admin.MapGet("/advisors", async (int? page, int? pageSize, AppDbContext db, CancellationToken ct) =>
{
    var size = Math.Clamp(pageSize ?? 50, 1, 200);
    var currentPage = Math.Max(page ?? 1, 1);
    var query = db.Advisors.AsNoTracking().Include(a => a.User).OrderBy(a => a.User.FullName);
    var total = await query.CountAsync(ct);
    var items = await query.Skip((currentPage - 1) * size).Take(size).ToListAsync(ct);
    return Results.Ok(new
    {
        items = items.Select(a => new { id = a.UserId, name = a.User.FullName, email = a.User.Email, designation = a.Designation, department = a.Department, specialization = a.Specialization, maxGroups = a.MaxGroups, status = a.User.IsActive ? "active" : "on-leave" }),
        page = currentPage, pageSize = size, total
    });
});
admin.MapPost("/advisors", async (AccountAdvisorRequest request, AppDbContext db,
    IPasswordHasher<AppUser> hasher, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Name) || !ValidEmail(request.Email) || request.Password.Length < 12 || request.MaxGroups is < 1 or > 10)
        return Validation("advisor", "Name, valid email, password of at least 12 characters, and capacity from 1 to 10 are required.");
    var email = NormalizeEmail(request.Email);
    if (await db.Users.AnyAsync(x => x.NormalizedEmail == email, ct))
        return Results.Conflict(new { error = "Email already exists." });
    var user = new AppUser { FullName = request.Name.Trim(), Email = request.Email.Trim(), NormalizedEmail = email, Role = "advisor" };
    user.PasswordHash = hasher.HashPassword(user, request.Password);
    user.Advisor = new AdvisorProfile { Designation = request.Designation.Trim(), Department = request.Department.Trim(), Specialization = request.Specialization.Trim(), MaxGroups = request.MaxGroups };
    db.Users.Add(user);
    AddAudit(db, actor, "Created advisor", "Advisor", user.Id.ToString(), "Advisor profile created.");
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/admin/advisors/{user.Id}", new { id = user.Id, name = user.FullName, email = user.Email, designation = user.Advisor.Designation, department = user.Advisor.Department, specialization = user.Advisor.Specialization, maxGroups = user.Advisor.MaxGroups, status = "active" });
});
admin.MapPatch("/advisors/{id:guid}", async (Guid id, AdvisorPatch request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var profile = await db.Advisors.Include(a => a.User).SingleOrDefaultAsync(a => a.UserId == id, ct);
    if (profile is null) return Results.NotFound();
    if (request.Email is not null && !ValidEmail(request.Email)) return Validation("email", "Enter a valid email address.");
    if (request.MaxGroups is < 1 or > 10) return Validation("maxGroups", "Capacity must be between 1 and 10.");
    if (request.Name is not null) profile.User.FullName = request.Name.Trim();
    if (request.Email is not null) { profile.User.Email = request.Email.Trim(); profile.User.NormalizedEmail = NormalizeEmail(request.Email); }
    if (request.Designation is not null) profile.Designation = request.Designation.Trim();
    if (request.Department is not null) profile.Department = request.Department.Trim();
    if (request.Specialization is not null) profile.Specialization = request.Specialization.Trim();
    if (request.MaxGroups.HasValue)
    {
        var load = await db.AdvisorAssignments.CountAsync(a => a.AdvisorId == id && a.EndedAt == null, ct);
        if (request.MaxGroups.Value < load) return Results.Conflict(new { error = "Capacity cannot be lower than the current active group count." });
        profile.MaxGroups = request.MaxGroups.Value;
    }
    if (request.IsActive.HasValue) profile.User.IsActive = request.IsActive.Value;
    AddAudit(db, actor, "Updated advisor", "Advisor", id.ToString(), "Advisor profile updated.");
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});

admin.MapPost("/groups", async (CreateGroupRequest request, AppDbContext db, ClaimsPrincipal actor, IConfiguration config, CancellationToken ct) =>
{
    var minSize = config.GetValue("GroupRules:MinimumSize", 2);
    var maxSize = config.GetValue("GroupRules:MaximumSize", 4);
    if (string.IsNullOrWhiteSpace(request.Name) || request.MemberIds.Count is < 2 or > 4 ||
        request.MemberIds.Distinct().Count() != request.MemberIds.Count)
        return Validation("group", "A group needs a name and 2–4 distinct students.");
    if (request.MemberIds.Count < minSize || request.MemberIds.Count > maxSize)
        return Validation("memberIds", $"Groups must contain between {minSize} and {maxSize} students.");
    var session = await db.AcademicSessions.SingleOrDefaultAsync(s => s.Status == "active", ct);
    if (session is null) return Validation("session", "There is no active academic session.");
    var users = await db.Users.Include(u => u.Student).Where(u => request.MemberIds.Contains(u.Id) && u.Role == "student" && u.IsActive).ToListAsync(ct);
    if (users.Count != request.MemberIds.Count || users.Any(u => u.Student is null || u.Student.SessionId != session.Id))
        return Validation("members", "One or more selected students are not active.");
    if (await db.GroupMembers.AnyAsync(m => m.SessionId == session.Id && request.MemberIds.Contains(m.StudentId) && m.Status == "active", ct))
        return Results.Conflict(new { error = "A selected student already belongs to an active group in this session." });
    AdvisorProfile? advisor = null;
    if (request.AdvisorId.HasValue)
    {
        advisor = await db.Advisors.Include(a => a.User).SingleOrDefaultAsync(a => a.UserId == request.AdvisorId && a.User.IsActive, ct);
        if (advisor is null) return Validation("advisorId", "The selected advisor is not active.");
        var activeLoad = await db.AdvisorAssignments.CountAsync(a => a.AdvisorId == advisor.UserId && a.EndedAt == null, ct);
        if (activeLoad >= advisor.MaxGroups) return Results.Conflict(new { error = "The selected advisor is at capacity." });
    }
    await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
    var year = session.Name.FirstOrDefault(char.IsDigit) == default ? DateTime.UtcNow.Year % 100 : ParseYear(session.Name);
    var groupCount = await db.Groups.CountAsync(g => g.SessionId == session.Id, ct);
    var group = new FypGroup { SessionId = session.Id, Code = $"FYP-{year:00}-{groupCount + 1:00}", Name = request.Name.Trim(), Origin = "admin" };
    db.Groups.Add(group);
    foreach (var member in users)
        db.GroupMembers.Add(new GroupMember { GroupId = group.Id, SessionId = session.Id, StudentId = member.Id });
    if (advisor is not null) db.AdvisorAssignments.Add(new AdvisorAssignment { GroupId = group.Id, AdvisorId = advisor.UserId, AssignedById = UserId(actor) });
    var project = new Project { GroupId = group.Id, Title = $"{group.Name} project", Domain = "To be decided", Description = "Project details will be added after the proposal is submitted." };
    db.Projects.Add(project);
    foreach (var member in users) AddNotification(db, member.Id, "You were added to a group", $"You are now a member of {group.Code} ({group.Name}).", "success");
    AddAudit(db, actor, "Created group", "Group", group.Id.ToString(), $"Created {group.Code} with {users.Count} members.");
    try { await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); }
    catch (DbUpdateException) { return Results.Conflict(new { error = "Group membership conflicts with another active group." }); }
    return Results.Created($"/api/groups/{group.Id}", new { id = group.Id, code = group.Code, name = group.Name, sessionId = session.Id, memberIds = users.Select(u => u.Id), advisorId = advisor?.UserId, origin = group.Origin, status = group.Status, createdAt = group.CreatedAt });
});
admin.MapDelete("/groups/{id:guid}", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var group = await db.Groups.SingleOrDefaultAsync(g => g.Id == id && g.Status == "active", ct);
    if (group is null) return Results.NotFound();
    if (await db.Evaluations.AnyAsync(e => e.ProjectId == db.Projects.Where(p => p.GroupId == id).Select(p => p.Id).FirstOrDefault(), ct))
        return Results.Conflict(new { error = "Groups with evaluation records cannot be archived." });
    group.Status = "archived";
    var memberships = await db.GroupMembers.Where(m => m.GroupId == id && m.Status == "active").ToListAsync(ct);
    foreach (var membership in memberships) { membership.Status = "removed"; membership.RemovedAt = DateTimeOffset.UtcNow; }
    var assignment = await db.AdvisorAssignments.SingleOrDefaultAsync(a => a.GroupId == id && a.EndedAt == null, ct);
    if (assignment is not null) assignment.EndedAt = DateTimeOffset.UtcNow;
    AddAudit(db, actor, "Archived group", "Group", id.ToString(), "Group archived and active memberships released.");
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
admin.MapPost("/groups/{id:guid}/approve", (Guid id, ProposalDecisionRequest request, HttpContext context) =>
    ReviewProposalAsync(id, "approved", request, context));
admin.MapPost("/groups/{id:guid}/request-changes", (Guid id, ProposalDecisionRequest request, HttpContext context) =>
    ReviewProposalAsync(id, "changes-requested", request, context));
admin.MapPost("/groups/{id:guid}/reject", (Guid id, ProposalDecisionRequest request, HttpContext context) =>
    ReviewProposalAsync(id, "rejected", request, context));
admin.MapPut("/groups/{id:guid}/advisor", async (Guid id, AssignAdvisorRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Reason)) return Validation("reason", "A reassignment reason is required.");
    var group = await db.Groups.SingleOrDefaultAsync(g => g.Id == id && g.Status == "active", ct);
    if (group is null) return Results.NotFound();
    var advisor = await db.Advisors.Include(a => a.User).SingleOrDefaultAsync(a => a.UserId == request.AdvisorId && a.User.IsActive, ct);
    if (advisor is null) return Validation("advisorId", "The selected advisor is not active.");
    var previous = await db.AdvisorAssignments.SingleOrDefaultAsync(a => a.GroupId == id && a.EndedAt == null, ct);
    if (previous?.AdvisorId == request.AdvisorId) return Results.Conflict(new { error = "This advisor is already assigned to the group." });
    var activeLoad = await db.AdvisorAssignments.CountAsync(a => a.AdvisorId == request.AdvisorId && a.EndedAt == null, ct);
    if (activeLoad >= advisor.MaxGroups) return Results.Conflict(new { error = "The selected advisor is at capacity." });
    var now = DateTimeOffset.UtcNow;
    if (previous is not null) { previous.EndedAt = now; previous.Reason = request.Reason.Trim(); }
    db.AdvisorAssignments.Add(new AdvisorAssignment { GroupId = id, AdvisorId = advisor.UserId, AssignedById = UserId(actor), AssignedAt = now, Reason = request.Reason.Trim() });
    AddAudit(db, actor, previous is null ? "Assigned advisor" : "Reassigned advisor", "Group", id.ToString(), request.Reason.Trim());
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
admin.MapPost("/results/{evaluationId:guid}/publish", async (Guid evaluationId, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var evaluation = await db.Evaluations.Include(e => e.Scores).Include(e => e.Project).ThenInclude(p => p.Group)
        .SingleOrDefaultAsync(e => e.Id == evaluationId, ct);
    if (evaluation is null) return Results.NotFound();
    if (evaluation.Status != "submitted") return Results.Conflict(new { error = "Only submitted evaluations can be published." });
    evaluation.Status = "published";
    evaluation.PublishedAt = DateTimeOffset.UtcNow;
    evaluation.Project.Stage = "completed";
    foreach (var member in await db.GroupMembers.Where(m => m.GroupId == evaluation.Project.GroupId && m.Status == "active").ToListAsync(ct))
        AddNotification(db, member.StudentId, "Official results published", "Your project marks are now available.", "success");
    AddAudit(db, actor, "Published results", "Evaluation", evaluation.Id.ToString(), "Finalized result published.");
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
admin.MapGet("/audit-logs", async (int? page, int? pageSize, AppDbContext db, CancellationToken ct) =>
{
    var size = Math.Clamp(pageSize ?? 50, 1, 200);
    var currentPage = Math.Max(page ?? 1, 1);
    var query = db.AuditLogs.AsNoTracking().OrderByDescending(a => a.At);
    var total = await query.CountAsync(ct);
    var items = await query.Skip((currentPage - 1) * size).Take(size).ToListAsync(ct);
    return Results.Ok(new { items, page = currentPage, pageSize = size, total });
});

var groupsApi = app.MapGroup("/api/groups").RequireAuthorization();
var studentsApi = app.MapGroup("/api/students").RequireAuthorization();
studentsApi.MapGet("/lookup", async (string? regNo, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (!actor.IsInRole("student")) return Results.Forbid();
    if (string.IsNullOrWhiteSpace(regNo)) return Validation("regNo", "Registration number is required.");
    var sessionId = await db.AcademicSessions.Where(s => s.Status == "active").Select(s => (Guid?)s.Id).SingleOrDefaultAsync(ct);
    var actorId = UserId(actor);
    if (!sessionId.HasValue || !await db.Students.AnyAsync(s => s.UserId == actorId && s.SessionId == sessionId, ct))
        return Results.Conflict(new { error = "Your student profile is not enrolled in the active academic session." });
    var normalized = regNo.Trim().ToUpperInvariant();
    var student = await db.Students.AsNoTracking().Where(s => s.SessionId == sessionId && s.RegistrationNumber == normalized)
        .Select(s => new { id = s.UserId, name = s.User.FullName, regNo = s.RegistrationNumber, isActive = s.User.IsActive })
        .SingleOrDefaultAsync(ct);
    if (student is null || !student.isActive || student.id == actorId ||
        await db.GroupMembers.AnyAsync(m => m.SessionId == sessionId && m.StudentId == student.id && m.Status == "active", ct))
        return Results.NotFound();
    return Results.Ok(new { student.id, student.name, student.regNo });
}).RequireAuthorization(new Microsoft.AspNetCore.Authorization.AuthorizeAttribute { Roles = "student" });

groupsApi.MapPost("/invitations", async (InvitationRequest request, AppDbContext db, ClaimsPrincipal actor, IConfiguration config, CancellationToken ct) =>
{
    if (!actor.IsInRole("student")) return Results.Forbid();
    var senderId = UserId(actor);
    var sessionId = await db.AcademicSessions.Where(s => s.Status == "active").Select(s => (Guid?)s.Id).SingleOrDefaultAsync(ct);
    if (!sessionId.HasValue) return Validation("session", "There is no active academic session.");
    var target = await db.Students.Include(s => s.User).SingleOrDefaultAsync(s =>
        s.RegistrationNumber == request.RegNo.Trim().ToUpper() && s.SessionId == sessionId, ct);
    if (target is null || !target.User.IsActive) return Validation("regNo", "No active student was found with that registration number in this session.");
    if (target.UserId == senderId) return Validation("regNo", "You cannot invite yourself.");
    if (!await db.Students.AnyAsync(s => s.UserId == senderId && s.SessionId == sessionId, ct))
        return Results.Conflict(new { error = "Your student profile is not enrolled in the active academic session." });
    if (await db.GroupMembers.AnyAsync(m => m.SessionId == sessionId && m.StudentId == target.UserId && m.Status == "active", ct))
        return Results.Conflict(new { error = "That student already belongs to an active group." });
    if (await db.GroupInvitations.AnyAsync(i => i.FromStudentId == senderId && i.ToStudentId == target.UserId, ct))
        return Results.Conflict(new { error = "You already invited this student." });
    var membership = await db.GroupMembers.FirstOrDefaultAsync(m => m.SessionId == sessionId && m.StudentId == senderId && m.Status == "active", ct);
    if (membership is not null && await db.GroupMembers.CountAsync(m => m.GroupId == membership.GroupId && m.Status == "active", ct) >= config.GetValue("GroupRules:MaximumSize", 4))
        return Results.Conflict(new { error = "This group has reached its maximum size." });
    var invitation = new GroupInvitation
    {
        FromStudentId = senderId,
        ToStudentId = target.UserId,
        GroupId = membership?.GroupId,
        Context = request.Context is "active-group" ? "active-group" : "proposal-draft"
    };
    db.GroupInvitations.Add(invitation);
    AddNotification(db, target.UserId, "Group invitation", $"{actor.Identity?.Name} invited you to join a project group.", "info");
    AddAudit(db, actor, "Sent group invitation", "GroupInvitation", invitation.Id.ToString(), "Invitation sent by registration number.");
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/groups/invitations/{invitation.Id}", new { id = invitation.Id, name = target.User.FullName });
}).RequireAuthorization(new Microsoft.AspNetCore.Authorization.AuthorizeAttribute { Roles = "student" });
groupsApi.MapPost("/proposals", async (ProposeGroupRequest request, AppDbContext db, ClaimsPrincipal actor, IConfiguration config, CancellationToken ct) =>
{
    var minSize = config.GetValue("GroupRules:MinimumSize", 2);
    var maxSize = config.GetValue("GroupRules:MaximumSize", 4);
    var teammateCount = request.MemberRegNos.Count + 1;
    var studentId = UserId(actor);
    if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Domain) ||
        request.Summary.Trim().Length < 40 || request.Objectives.Count(o => !string.IsNullOrWhiteSpace(o)) < 2 ||
        teammateCount < minSize || teammateCount > maxSize)
        return Validation("proposal", $"Provide a title, domain, summary of at least 40 characters, two objectives, and a group of {minSize}–{maxSize} students.");
    var session = await db.AcademicSessions.SingleOrDefaultAsync(s => s.Status == "active", ct);
    if (session is null) return Validation("session", "There is no active academic session.");
    if (!await db.Students.AnyAsync(s => s.UserId == studentId && s.SessionId == session.Id, ct))
        return Results.Conflict(new { error = "Your student profile is not enrolled in the active academic session." });
    if (await db.GroupProposals.AnyAsync(p => p.ProposedById == studentId && p.Status == "pending", ct))
        return Results.Conflict(new { error = "You already have a proposal awaiting review." });
    var memberIds = new List<Guid> { studentId };
    foreach (var regNo in request.MemberRegNos)
    {
        var normalized = regNo.Trim().ToUpperInvariant();
        var member = await db.Students.AsNoTracking().SingleOrDefaultAsync(s => s.RegistrationNumber == normalized && s.SessionId == session.Id, ct);
        if (member is null) return Validation("memberRegNos", $"No student found with registration number {normalized}.");
        if (memberIds.Contains(member.UserId)) return Validation("memberRegNos", "A student was included more than once.");
        memberIds.Add(member.UserId);
    }
    if (await db.GroupMembers.AnyAsync(m => m.SessionId == session.Id && memberIds.Contains(m.StudentId) && m.Status == "active", ct))
        return Results.Conflict(new { error = "A selected student already belongs to an active group." });
    var proposal = new GroupProposal
    {
        SessionId = session.Id,
        ProposedById = studentId,
        Title = request.Title.Trim(),
        Domain = request.Domain.Trim(),
        Summary = request.Summary.Trim(),
        ObjectivesJson = JsonSerializer.Serialize(request.Objectives.Where(o => !string.IsNullOrWhiteSpace(o)).Select(o => o.Trim())),
        MemberIdsJson = JsonSerializer.Serialize(memberIds)
    };
    db.GroupProposals.Add(proposal);
    var admins = await db.Users.Where(u => u.Role == "admin" && u.IsActive).Select(u => u.Id).ToListAsync(ct);
    foreach (var adminId in admins) AddNotification(db, adminId, "Group proposal awaiting review", $"{request.Title.Trim()} was proposed for review.", "warning");
    AddAudit(db, actor, "Submitted proposal", "GroupProposal", proposal.Id.ToString(), $"Proposal submitted for {memberIds.Count} members.");
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/groups/proposals/{proposal.Id}", new
    {
        id = proposal.Id, title = proposal.Title, domain = proposal.Domain, summary = proposal.Summary,
        objectives = request.Objectives, sessionId = proposal.SessionId, proposedById = proposal.ProposedById,
        memberIds, status = proposal.Status, submittedAt = proposal.SubmittedAt
    });
}).RequireAuthorization(new Microsoft.AspNetCore.Authorization.AuthorizeAttribute { Roles = "student" });
groupsApi.MapGet("/{id:guid}", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var group = await db.Groups.AsNoTracking().Include(g => g.Members).SingleOrDefaultAsync(g => g.Id == id, ct);
    if (group is null) return Results.NotFound();
    if (!await CanAccessGroup(db, actor, group.Id, ct)) return Results.Forbid();
    return Results.Ok(new { id = group.Id, group.Code, group.Name, group.SessionId, memberIds = group.Members.Where(m => m.Status == "active").Select(m => m.StudentId), group.Status, group.Origin });
});

var projectsApi = app.MapGroup("/api/projects").RequireAuthorization();
projectsApi.MapGet("/{id:guid}", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var project = await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Id == id, ct);
    if (project is null) return Results.NotFound();
    if (!await CanAccessGroup(db, actor, project.GroupId, ct)) return Results.Forbid();
    return Results.Ok(new { project.Id, project.GroupId, project.Title, project.Domain, project.Description, objectives = ReadStrings(project.ObjectivesJson), project.Methodology, project.Stage, project.UpdatedAt });
});
projectsApi.MapPatch("/{id:guid}", async (Guid id, ProjectPatch request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var project = await db.Projects.Include(p => p.Group).SingleOrDefaultAsync(p => p.Id == id, ct);
    if (project is null) return Results.NotFound();
    var role = actor.FindFirstValue(ClaimTypes.Role);
    if (role == "student")
    {
        if (!await IsGroupMember(db, UserId(actor), project.GroupId, ct)) return Results.Forbid();
        if (project.Stage is "final" or "completed") return Results.Conflict(new { error = "Project details are locked at this stage." });
    }
    else if (role == "advisor" && !await IsAssignedAdvisor(db, UserId(actor), project.GroupId, ct)) return Results.Forbid();
    if (request.Title is not null && string.IsNullOrWhiteSpace(request.Title)) return Validation("title", "Title cannot be empty.");
    if (request.Title is not null) project.Title = request.Title.Trim();
    if (request.Domain is not null) project.Domain = request.Domain.Trim();
    if (request.Description is not null) project.Description = request.Description.Trim();
    if (request.Objectives is not null) project.ObjectivesJson = JsonSerializer.Serialize(request.Objectives.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()));
    if (request.Methodology is not null) project.Methodology = request.Methodology.Trim();
    project.UpdatedAt = DateTimeOffset.UtcNow;
    AddAudit(db, actor, "Updated project", "Project", id.ToString(), "Project details updated.");
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
projectsApi.MapGet("/{id:guid}/milestones", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var project = await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Id == id, ct);
    if (project is null) return Results.NotFound();
    if (!await CanAccessGroup(db, actor, project.GroupId, ct)) return Results.Forbid();
    return Results.Ok(await db.Milestones.AsNoTracking().Where(m => m.ProjectId == id).OrderBy(m => m.DueDate).ToListAsync(ct));
});
projectsApi.MapPost("/{id:guid}/milestones", (Guid id, MilestoneRequest request, HttpContext context) =>
    CreateMilestoneAsync(id, request, context));
var milestonesApi = app.MapGroup("/api/milestones").RequireAuthorization();
milestonesApi.MapPatch("/{id:guid}", async (Guid id, MilestoneCompletionRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var milestone = await db.Milestones.SingleOrDefaultAsync(m => m.Id == id, ct);
    if (milestone is null) return Results.NotFound();
    var project = await db.Projects.SingleAsync(p => p.Id == milestone.ProjectId, ct);
    if (actor.IsInRole("advisor"))
    {
        if (!await IsAssignedAdvisor(db, UserId(actor), project.GroupId, ct)) return Results.Forbid();
    }
    else if (!actor.IsInRole("admin")) return Results.Forbid();
    milestone.Status = request.Completed ? "completed" : milestone.DueDate < DateTimeOffset.UtcNow ? "overdue" : "upcoming";
    milestone.CompletedAt = request.Completed ? DateTimeOffset.UtcNow : null;
    AddAudit(db, actor, request.Completed ? "Completed milestone" : "Reopened milestone", "Milestone", id.ToString(), milestone.Title);
    if (request.Completed)
        foreach (var member in await db.GroupMembers.Where(m => m.GroupId == project.GroupId && m.Status == "active").ToListAsync(ct))
            AddNotification(db, member.StudentId, "Milestone completed", $"{milestone.Title} was marked complete.", "info");
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});

projectsApi.MapGet("/{id:guid}/submissions", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var project = await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Id == id, ct);
    if (project is null) return Results.NotFound();
    if (!await CanAccessGroup(db, actor, project.GroupId, ct)) return Results.Forbid();
    return Results.Ok(await db.Submissions.AsNoTracking().Where(s => s.ProjectId == id).OrderByDescending(s => s.SubmittedAt)
        .Select(s => new { s.Id, s.Type, s.Version, s.FileName, s.FileSize, s.Note, s.SubmittedById, s.SubmittedAt, s.Status }).ToListAsync(ct));
});
projectsApi.MapPost("/{id:guid}/submissions", (Guid id, HttpRequest request, HttpContext context) =>
    UploadSubmissionAsync(id, request, context));
projectsApi.MapGet("/{id:guid}/results", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var project = await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Id == id, ct);
    if (project is null) return Results.NotFound();
    if (!await CanAccessGroup(db, actor, project.GroupId, ct)) return Results.Forbid();
    var result = await db.Evaluations.Include(e => e.Scores).SingleOrDefaultAsync(e => e.ProjectId == id, ct);
    if (result is null || (actor.IsInRole("student") && result.Status != "published")) return Results.NotFound();
    return Results.Ok(new { result.Id, result.Status, result.Remarks, result.SubmittedAt, result.PublishedAt, scores = result.Scores.Select(s => new { s.CriterionId, s.CriterionName, s.MaximumMarks, s.AwardedMarks }) });
});
projectsApi.MapPost("/{id:guid}/evaluations", (Guid id, HttpContext context) => SaveEvaluationAsync(id, context));

var submissionsApi = app.MapGroup("/api/submissions").RequireAuthorization();
submissionsApi.MapGet("/{id:guid}", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var submission = await db.Submissions.AsNoTracking().SingleOrDefaultAsync(s => s.Id == id, ct);
    if (submission is null) return Results.NotFound();
    var groupId = await db.Projects.Where(p => p.Id == submission.ProjectId).Select(p => p.GroupId).SingleAsync(ct);
    if (!await CanAccessGroup(db, actor, groupId, ct)) return Results.Forbid();
    return Results.Ok(new { submission.Id, submission.Type, submission.Version, submission.FileName, submission.FileSize, submission.Note, submission.Status, submission.SubmittedAt });
});
submissionsApi.MapGet("/{id:guid}/download", async (Guid id, AppDbContext db, ClaimsPrincipal actor, IConfiguration config, CancellationToken ct) =>
{
    var submission = await db.Submissions.AsNoTracking().SingleOrDefaultAsync(s => s.Id == id, ct);
    if (submission is null) return Results.NotFound();
    var groupId = await db.Projects.Where(p => p.Id == submission.ProjectId).Select(p => p.GroupId).SingleAsync(ct);
    if (!await CanAccessGroup(db, actor, groupId, ct)) return Results.Forbid();
    var path = Path.Combine(UploadDirectory(config), submission.StorageKey);
    if (!File.Exists(path)) return Results.NotFound();
    return Results.File(path, submission.ContentType, submission.FileName);
});
submissionsApi.MapPost("/{id:guid}/reviews", async (Guid id, ReviewRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (!actor.IsInRole("advisor")) return Results.Forbid();
    if (string.IsNullOrWhiteSpace(request.Comment) ||
        request.Decision is not ("approved" or "revision-requested" or "rejected"))
        return Validation("review", "A valid decision and written comment are required.");
    var submission = await db.Submissions.SingleOrDefaultAsync(s => s.Id == id, ct);
    if (submission is null) return Results.NotFound();
    var project = await db.Projects.SingleAsync(p => p.Id == submission.ProjectId, ct);
    if (!await IsAssignedAdvisor(db, UserId(actor), project.GroupId, ct)) return Results.Forbid();
    if (submission.Status is "approved" or "rejected") return Results.Conflict(new { error = "This submission is already finalized." });
    submission.Status = request.Decision;
    db.Reviews.Add(new Review { SubmissionId = id, AdvisorId = UserId(actor), Decision = request.Decision, Comment = request.Comment.Trim() });
    var members = await db.GroupMembers.Where(m => m.GroupId == project.GroupId && m.Status == "active").Select(m => m.StudentId).ToListAsync(ct);
    foreach (var member in members) AddNotification(db, member, $"Submission {request.Decision}", request.Comment.Trim(), request.Decision == "approved" ? "success" : "warning");
    AddAudit(db, actor, "Reviewed submission", "Submission", id.ToString(), request.Decision);
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
}).RequireAuthorization(new Microsoft.AspNetCore.Authorization.AuthorizeAttribute { Roles = "advisor" });

var evaluationsApi = app.MapGroup("/api/evaluations").RequireAuthorization();
evaluationsApi.MapPut("/{id:guid}", (Guid id, HttpContext context) => UpdateEvaluationAsync(id, context));
evaluationsApi.MapPost("/{id:guid}/submit", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var evaluation = await db.Evaluations.Include(e => e.Scores).Include(e => e.Project).SingleOrDefaultAsync(e => e.Id == id, ct);
    if (evaluation is null) return Results.NotFound();
    if (evaluation.AdvisorId != UserId(actor) || !await IsAssignedAdvisor(db, UserId(actor), evaluation.Project.GroupId, ct)) return Results.Forbid();
    if (evaluation.Status != "draft" || evaluation.Scores.Count != 5) return Results.Conflict(new { error = "A complete draft evaluation is required before submission." });
    evaluation.Status = "submitted";
    evaluation.SubmittedAt = DateTimeOffset.UtcNow;
    AddAudit(db, actor, "Submitted evaluation", "Evaluation", id.ToString(), "Criterion-based evaluation submitted for admin publication.");
    foreach (var adminId in await db.Users.Where(u => u.Role == "admin" && u.IsActive).Select(u => u.Id).ToListAsync(ct))
        AddNotification(db, adminId, "Evaluation submitted", "An advisor submitted an evaluation for publication.", "info");
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
}).RequireAuthorization(new Microsoft.AspNetCore.Authorization.AuthorizeAttribute { Roles = "advisor" });

var notificationsApi = app.MapGroup("/api/notifications").RequireAuthorization();
notificationsApi.MapPatch("/read-all", async (AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var userId = UserId(actor);
    var unread = await db.Notifications.Where(n => n.UserId == userId && !n.IsRead).ToListAsync(ct);
    foreach (var item in unread) item.IsRead = true;
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
notificationsApi.MapGet("/", async (int? page, int? pageSize, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var size = Math.Clamp(pageSize ?? 50, 1, 200);
    var currentPage = Math.Max(page ?? 1, 1);
    var userId = UserId(actor);
    var query = db.Notifications.AsNoTracking().Where(n => n.UserId == userId).OrderByDescending(n => n.CreatedAt);
    var total = await query.CountAsync(ct);
    return Results.Ok(new { items = await query.Skip((currentPage - 1) * size).Take(size).ToListAsync(ct), page = currentPage, pageSize = size, total });
});
notificationsApi.MapPatch("/{id:guid}/read", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var userId = UserId(actor);
    var notification = await db.Notifications.SingleOrDefaultAsync(n => n.Id == id && n.UserId == userId, ct);
    if (notification is null) return Results.NotFound();
    notification.IsRead = true;
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});

var assistant = app.MapGroup("/api/assistant").RequireAuthorization();
assistant.MapPost("/chat", async (AssistantRequest request, AppDbContext db, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Question) || request.Question.Length > 2000)
        return Validation("question", "Question must contain 1–2000 characters.");
    var docs = await db.Guidelines.AsNoTracking().Where(g => g.IsActive).ToListAsync(ct);
    var match = docs.FirstOrDefault(g => request.Question.Split(' ', StringSplitOptions.RemoveEmptyEntries)
        .Any(term => term.Length > 3 && (g.Title.Contains(term, StringComparison.OrdinalIgnoreCase) || g.Content.Contains(term, StringComparison.OrdinalIgnoreCase))));
    var answer = match is null
        ? "I could not find this in the currently approved guidelines. Please contact your advisor or coordinator for an official answer."
        : $"{match.Content}\n\nSource: {match.Title}";
    return Results.Ok(new { answer, source = match?.Title });
}).RequireRateLimiting("assistant");

var adminContent = app.MapGroup("/api/admin").RequireAuthorization(new Microsoft.AspNetCore.Authorization.AuthorizeAttribute { Roles = "admin" });
adminContent.MapPost("/sessions", async (SessionRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Name) || request.EndDate <= request.StartDate)
        return Validation("session", "Name and a valid start/end date range are required.");
    if (await db.AcademicSessions.AnyAsync(s => s.Name == request.Name.Trim(), ct))
        return Results.Conflict(new { error = "Academic session name already exists." });
    var status = await db.AcademicSessions.AnyAsync(s => s.Status == "active", ct) ? "upcoming" : "active";
    var session = new AcademicSession { Name = request.Name.Trim(), StartDate = request.StartDate, EndDate = request.EndDate, Status = status };
    db.AcademicSessions.Add(session);
    AddAudit(db, actor, "Created session", "AcademicSession", session.Id.ToString(), session.Name);
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/admin/sessions/{session.Id}", new { id = session.Id, name = session.Name, startDate = session.StartDate, endDate = session.EndDate, status = session.Status });
});
adminContent.MapPost("/deadlines", async (DeadlineRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Title) || !await db.AcademicSessions.AnyAsync(s => s.Id == request.SessionId, ct))
        return Validation("deadline", "A title and valid academic session are required.");
    var deadline = new OfficialDeadline { SessionId = request.SessionId, Type = request.Type, Title = request.Title.Trim(), DueDate = request.DueDate, Description = request.Description.Trim() };
    db.OfficialDeadlines.Add(deadline);
    AddAudit(db, actor, "Added deadline", "OfficialDeadline", deadline.Id.ToString(), deadline.Title);
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/admin/deadlines/{deadline.Id}", new { id = deadline.Id, sessionId = deadline.SessionId, type = deadline.Type, title = deadline.Title, dueDate = deadline.DueDate, description = deadline.Description });
});
adminContent.MapDelete("/deadlines/{id:guid}", async (Guid id, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var deadline = await db.OfficialDeadlines.SingleOrDefaultAsync(d => d.Id == id, ct);
    if (deadline is null) return Results.NotFound();
    db.OfficialDeadlines.Remove(deadline);
    AddAudit(db, actor, "Removed deadline", "OfficialDeadline", id.ToString(), deadline.Title);
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
adminContent.MapPost("/guidelines", async (GuidelineRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Content))
        return Validation("guideline", "Title and content are required.");
    var guideline = new GuidelineDocument { Title = request.Title.Trim(), Category = request.Category.Trim(), Content = request.Content.Trim() };
    db.Guidelines.Add(guideline);
    AddAudit(db, actor, "Published guideline", "Guideline", guideline.Id.ToString(), guideline.Title);
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/admin/guidelines/{guideline.Id}", new { id = guideline.Id, title = guideline.Title, category = guideline.Category, content = guideline.Content, updatedAt = guideline.UpdatedAt });
});
adminContent.MapPut("/guidelines/{id:guid}", async (Guid id, GuidelineUpdateRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    var guideline = await db.Guidelines.SingleOrDefaultAsync(g => g.Id == id, ct);
    if (guideline is null) return Results.NotFound();
    if (string.IsNullOrWhiteSpace(request.Content)) return Validation("content", "Content cannot be empty.");
    guideline.Content = request.Content.Trim();
    guideline.UpdatedAt = DateTimeOffset.UtcNow;
    AddAudit(db, actor, "Updated guideline", "Guideline", id.ToString(), guideline.Title);
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});
adminContent.MapPost("/announcements", async (AnnouncementRequest request, AppDbContext db, ClaimsPrincipal actor, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Body))
        return Validation("announcement", "Title and body are required.");
    var recipients = db.Users.Where(u => u.IsActive);
    if (request.Audience == "students") recipients = recipients.Where(u => u.Role == "student");
    else if (request.Audience == "advisors") recipients = recipients.Where(u => u.Role == "advisor");
    var recipientIds = await recipients.Select(u => u.Id).ToListAsync(ct);
    foreach (var recipient in recipientIds) AddNotification(db, recipient, request.Title.Trim(), request.Body.Trim(), "info");
    AddAudit(db, actor, "Posted announcement", "Announcement", "all", $"Announcement delivered to {recipientIds.Count} users.");
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { recipientCount = recipientIds.Count });
});

app.Run();

static async Task<IResult> ReviewProposalAsync(Guid id, string decision, ProposalDecisionRequest request, HttpContext context)
{
    var db = context.RequestServices.GetRequiredService<AppDbContext>();
    var actor = context.User;
    var ct = context.RequestAborted;
    var proposal = await db.GroupProposals.SingleOrDefaultAsync(p => p.Id == id, ct);
    if (proposal is null) return Results.NotFound();
    if (proposal.Status != "pending") return Results.Conflict(new { error = "This proposal has already been reviewed." });
    if (string.IsNullOrWhiteSpace(request.Note)) return Validation("note", "A review note is required.");
    if (decision == "changes-requested")
    {
        proposal.Status = decision;
        proposal.ReviewedById = UserId(actor);
        proposal.ReviewedAt = DateTimeOffset.UtcNow;
        proposal.ReviewNote = request.Note.Trim();
        AddNotification(db, proposal.ProposedById, "Group proposal needs changes", request.Note.Trim(), "warning");
        AddAudit(db, actor, "Requested proposal changes", "GroupProposal", id.ToString(), request.Note.Trim());
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }
    proposal.ReviewedById = UserId(actor);
    proposal.ReviewedAt = DateTimeOffset.UtcNow;
    proposal.ReviewNote = request.Note.Trim();
    if (decision == "rejected")
    {
        proposal.Status = decision;
        AddNotification(db, proposal.ProposedById, "Group proposal rejected", request.Note.Trim(), "warning");
        AddAudit(db, actor, "Rejected proposal", "GroupProposal", id.ToString(), request.Note.Trim());
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    var members = JsonSerializer.Deserialize<Guid[]>(proposal.MemberIdsJson) ?? [];
    var minSize = context.RequestServices.GetRequiredService<IConfiguration>().GetValue("GroupRules:MinimumSize", 2);
    var maxSize = context.RequestServices.GetRequiredService<IConfiguration>().GetValue("GroupRules:MaximumSize", 4);
    if (members.Length < minSize || members.Length > maxSize ||
        await db.GroupMembers.AnyAsync(m => m.SessionId == proposal.SessionId && members.Contains(m.StudentId) && m.Status == "active", ct))
        return Results.Conflict(new { error = "A proposed member is no longer available for this group." });
    AdvisorProfile? advisor = null;
    if (request.AdvisorId.HasValue)
    {
        advisor = await db.Advisors.Include(a => a.User).SingleOrDefaultAsync(a => a.UserId == request.AdvisorId && a.User.IsActive, ct);
        if (advisor is null) return Validation("advisorId", "Selected advisor is unavailable.");
        var load = await db.AdvisorAssignments.CountAsync(a => a.AdvisorId == advisor.UserId && a.EndedAt == null, ct);
        if (load >= advisor.MaxGroups) return Results.Conflict(new { error = "Selected advisor is at capacity." });
    }
    var session = await db.AcademicSessions.SingleAsync(s => s.Id == proposal.SessionId, ct);
    var count = await db.Groups.CountAsync(g => g.SessionId == session.Id, ct);
    var year = ParseYear(session.Name);
    var group = new FypGroup
    {
        SessionId = session.Id,
        Code = $"FYP-{year:00}-{count + 1:00}",
        Name = proposal.Title.Split('—')[0].Trim(),
        Origin = "proposal"
    };
    db.Groups.Add(group);
    foreach (var memberId in members)
        db.GroupMembers.Add(new GroupMember { GroupId = group.Id, SessionId = session.Id, StudentId = memberId });
    if (advisor is not null)
        db.AdvisorAssignments.Add(new AdvisorAssignment { GroupId = group.Id, AdvisorId = advisor.UserId, AssignedById = UserId(actor) });
    db.Projects.Add(new Project
    {
        GroupId = group.Id, Title = proposal.Title, Domain = proposal.Domain,
        Description = proposal.Summary, ObjectivesJson = proposal.ObjectivesJson
    });
    proposal.Status = "approved";
    foreach (var memberId in members) AddNotification(db, memberId, "Group proposal approved", $"{proposal.Title} is now group {group.Code}.", "success");
    AddAudit(db, actor, "Approved proposal", "GroupProposal", id.ToString(), $"Created group {group.Code}.");
    try { await db.SaveChangesAsync(ct); }
    catch (DbUpdateException) { return Results.Conflict(new { error = "Group membership conflicts with another active group." }); }
    return Results.NoContent();
}

static async Task<IResult> CreateMilestoneAsync(Guid projectId, MilestoneRequest request, HttpContext context)
{
    var db = context.RequestServices.GetRequiredService<AppDbContext>();
    var actor = context.User;
    var ct = context.RequestAborted;
    if (!actor.IsInRole("advisor") && !actor.IsInRole("admin")) return Results.Forbid();
    if (string.IsNullOrWhiteSpace(request.Title)) return Validation("title", "Title is required.");
    var project = await db.Projects.SingleOrDefaultAsync(p => p.Id == projectId, ct);
    if (project is null) return Results.NotFound();
    if (actor.IsInRole("advisor") && !await IsAssignedAdvisor(db, UserId(actor), project.GroupId, ct)) return Results.Forbid();
    var sessionId = await db.Groups.Where(g => g.Id == project.GroupId).Select(g => g.SessionId).SingleAsync(ct);
    var deadline = await db.OfficialDeadlines.Where(d => d.SessionId == sessionId)
        .Select(d => (DateTimeOffset?)d.DueDate).MaxAsync(ct);
    if (deadline.HasValue && request.DueDate > deadline.Value)
        return Validation("dueDate", "Internal milestones cannot extend beyond the final official deadline.");
    var milestone = new Milestone { ProjectId = projectId, Title = request.Title.Trim(), Description = request.Description.Trim(), DueDate = request.DueDate, CreatedByRole = actor.FindFirstValue(ClaimTypes.Role) ?? "advisor" };
    db.Milestones.Add(milestone);
    AddAudit(db, actor, "Set milestone", "Milestone", milestone.Id.ToString(), milestone.Title);
    foreach (var member in await db.GroupMembers.Where(m => m.GroupId == project.GroupId && m.Status == "active").ToListAsync(ct))
        AddNotification(db, member.StudentId, "New internal milestone", $"{milestone.Title} is due {milestone.DueDate:yyyy-MM-dd}.", "deadline");
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/projects/{projectId}/milestones/{milestone.Id}", new { id = milestone.Id, groupId = project.GroupId, title = milestone.Title, description = milestone.Description, dueDate = milestone.DueDate, createdByRole = milestone.CreatedByRole, status = milestone.Status });
}

static async Task<IResult> UploadSubmissionAsync(Guid projectId, HttpRequest request, HttpContext context)
{
    if (!context.User.IsInRole("student")) return Results.Forbid();
    if (!request.HasFormContentType) return Validation("file", "Upload must use multipart/form-data.");
    var form = await request.ReadFormAsync(context.RequestAborted);
    var file = form.Files.GetFile("file");
    var type = form["type"].ToString();
    var note = form["note"].ToString();
    if (file is null) return Validation("file", "Select a file to submit.");
    var maximumBytes = context.RequestServices.GetRequiredService<IConfiguration>().GetValue<long>("Upload:MaxBytes", 10 * 1024 * 1024);
    if (file.Length > maximumBytes) return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
    if (file.Length <= 0) return Validation("file", "The selected file is empty.");
    if (type is not ("proposal" or "progress" or "final"))
        return Validation("type", "Submission type must be proposal, progress, or final.");
    var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
    if (extension is not (".pdf" or ".docx")) return Validation("file", "Only PDF and DOCX files are accepted.");

    var db = context.RequestServices.GetRequiredService<AppDbContext>();
    var ct = context.RequestAborted;
    var project = await db.Projects.SingleOrDefaultAsync(p => p.Id == projectId, ct);
    if (project is null) return Results.NotFound();
    if (!await IsGroupMember(db, UserId(context.User), project.GroupId, ct)) return Results.Forbid();

    var storageKey = $"{Guid.NewGuid():N}{extension}";
    var directory = UploadDirectory(context.RequestServices.GetRequiredService<IConfiguration>());
    Directory.CreateDirectory(directory);
    var storedPath = Path.Combine(directory, storageKey);
    try
    {
        await using (var stream = File.Create(storedPath)) await file.CopyToAsync(stream, ct);
        if (!await ValidDocument(storedPath, extension, ct))
        {
            File.Delete(storedPath);
            return Validation("file", "The uploaded file content does not match a valid PDF or DOCX document.");
        }
        var version = (await db.Submissions.Where(s => s.ProjectId == projectId && s.Type == type).Select(s => (int?)s.Version).MaxAsync(ct) ?? 0) + 1;
        var submission = new Submission
        {
            ProjectId = projectId, SubmittedById = UserId(context.User), Type = type, Version = version,
            StorageKey = storageKey, FileName = Path.GetFileName(file.FileName), ContentType = extension == ".pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            FileSize = file.Length, Note = note.Trim()
        };
        db.Submissions.Add(submission);
        AddAudit(db, context.User, "Submitted document", "Submission", submission.Id.ToString(), $"{type} v{version}.");
        var advisorId = await db.AdvisorAssignments.Where(a => a.GroupId == project.GroupId && a.EndedAt == null).Select(a => (Guid?)a.AdvisorId).SingleOrDefaultAsync(ct);
        if (advisorId.HasValue) AddNotification(db, advisorId.Value, "New submission to review", $"A {type} submission v{version} is ready for review.", "info");
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/submissions/{submission.Id}", new { id = submission.Id, groupId = project.GroupId, type = submission.Type, version, fileName = submission.FileName, fileType = extension[1..], fileSizeKB = (int)Math.Ceiling(file.Length / 1024d), note = submission.Note, submittedById = submission.SubmittedById, submittedAt = submission.SubmittedAt, status = submission.Status, feedback = Array.Empty<object>() });
    }
    catch
    {
        if (File.Exists(storedPath)) File.Delete(storedPath);
        throw;
    }
}

static async Task<IResult> SaveEvaluationAsync(Guid projectId, HttpContext context)
{
    var db = context.RequestServices.GetRequiredService<AppDbContext>();
    var ct = context.RequestAborted;
    var actor = context.User;
    if (!actor.IsInRole("advisor")) return Results.Forbid();
    var request = await context.Request.ReadFromJsonAsync<EvaluationRequest>(cancellationToken: ct);
    if (request is null || string.IsNullOrWhiteSpace(request.Remarks)) return Validation("evaluation", "Criterion scores and overall remarks are required.");
    var project = await db.Projects.SingleOrDefaultAsync(p => p.Id == projectId, ct);
    if (project is null) return Results.NotFound();
    if (!await IsAssignedAdvisor(db, UserId(actor), project.GroupId, ct)) return Results.Forbid();
    var rubric = new Dictionary<string, (string Name, int Max)>(StringComparer.Ordinal)
    {
        ["crit-1"] = ("Problem definition & objectives", 10),
        ["crit-2"] = ("Literature review & analysis", 15),
        ["crit-3"] = ("Design & implementation", 30),
        ["crit-4"] = ("Testing & evaluation", 15),
        ["crit-5"] = ("Documentation & presentation", 30)
    };
    if (request.Scores.Count != rubric.Count || request.Scores.Any(pair =>
            !rubric.TryGetValue(pair.Key, out var item) || pair.Value < 0 || pair.Value > item.Max))
        return Validation("scores", "Every rubric criterion needs a score within its configured maximum.");
    var evaluation = await db.Evaluations.Include(e => e.Scores).SingleOrDefaultAsync(e => e.ProjectId == projectId, ct);
    if (evaluation?.Status == "published") return Results.Conflict(new { error = "Published marks are locked." });
    if (evaluation is null)
    {
        evaluation = new Evaluation { ProjectId = projectId, AdvisorId = UserId(actor) };
        db.Evaluations.Add(evaluation);
    }
    else if (evaluation.AdvisorId != UserId(actor) || evaluation.Status != "draft")
        return Results.Conflict(new { error = "Only your draft evaluation can be changed." });
    db.EvaluationScores.RemoveRange(evaluation.Scores);
    evaluation.Scores.Clear();
    foreach (var (criterionId, marks) in request.Scores)
    {
        var criterion = rubric[criterionId];
        evaluation.Scores.Add(new EvaluationScore
        {
            CriterionId = criterionId, CriterionName = criterion.Name, MaximumMarks = criterion.Max,
            AwardedMarks = marks
        });
    }
    evaluation.Remarks = request.Remarks.Trim();
    AddAudit(db, actor, "Saved evaluation", "Evaluation", evaluation.Id.ToString(), "Draft scores saved.");
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { id = evaluation.Id, total = evaluation.Scores.Sum(s => s.AwardedMarks), maxTotal = 100, status = evaluation.Status });
}

static async Task<IResult> UpdateEvaluationAsync(Guid id, HttpContext context)
{
    var db = context.RequestServices.GetRequiredService<AppDbContext>();
    var ct = context.RequestAborted;
    var evaluation = await db.Evaluations.SingleOrDefaultAsync(e => e.Id == id, ct);
    if (evaluation is null) return Results.NotFound();
    if (evaluation.AdvisorId != UserId(context.User) || evaluation.Status != "draft") return Results.Forbid();
    var request = await context.Request.ReadFromJsonAsync<EvaluationRequest>(cancellationToken: ct);
    if (request is null) return Validation("evaluation", "Evaluation body is required.");
    await context.Request.Body.DisposeAsync();
    context.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(request)));
    return await SaveEvaluationAsync(evaluation.ProjectId, context);
}

static async Task<bool> ValidDocument(string path, string extension, CancellationToken ct)
{
    await using var stream = File.OpenRead(path);
    var header = new byte[8];
    var count = await stream.ReadAsync(header.AsMemory(0, header.Length), ct);
    if (extension == ".pdf")
        return count >= 5 && Encoding.ASCII.GetString(header, 0, 5) == "%PDF-";
    if (count < 4 || header[0] != 0x50 || header[1] != 0x4B) return false;
    try
    {
        using var archive = ZipFile.OpenRead(path);
        return archive.Entries.Any(e => e.FullName == "word/document.xml");
    }
    catch (InvalidDataException) { return false; }
}

static bool ValidStudent(AccountStudentRequest request) =>
    !string.IsNullOrWhiteSpace(request.Name) &&
    ValidEmail(request.Email) &&
    System.Text.RegularExpressions.Regex.IsMatch(request.RegNo.Trim(), @"^[A-Z]{2}\d{2}-[A-Z]{2,4}-\d{3}$", System.Text.RegularExpressions.RegexOptions.IgnoreCase) &&
    request.Semester is >= 1 and <= 12;

static bool ValidEmail(string email) =>
    System.Text.RegularExpressions.Regex.IsMatch(email.Trim(), @"^[^\s@]+@[^\s@]+\.[^\s@]+$");

static string NormalizeEmail(string email) => email.Trim().ToUpperInvariant();
static Guid UserId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
static int ParseYear(string name)
{
    var match = System.Text.RegularExpressions.Regex.Match(name, @"\d{4}");
    return match.Success ? int.Parse(match.Value) % 100 : DateTime.UtcNow.Year % 100;
}
static bool FixedEquals(string left, string right)
{
    var a = Encoding.UTF8.GetBytes(left);
    var b = Encoding.UTF8.GetBytes(right);
    return a.Length == b.Length && CryptographicOperations.FixedTimeEquals(a, b);
}
static IResult Validation(string key, string message) =>
    Results.ValidationProblem(new Dictionary<string, string[]> { [key] = [message] });

static object PublicUser(AppUser user) => new { id = user.Id, name = user.FullName, email = user.Email, role = user.Role };
static void AddAudit(AppDbContext db, ClaimsPrincipal actor, string action, string entityType, string entityId, string details)
{
    db.AuditLogs.Add(new AuditLog
    {
        ActorId = Guid.TryParse(actor.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null,
        ActorName = actor.Identity?.Name ?? actor.FindFirstValue(ClaimTypes.Name) ?? "System",
        ActorRole = actor.FindFirstValue(ClaimTypes.Role) ?? "system",
        Action = action, Entity = $"{entityType} {entityId}", Details = details
    });
}
static void AddAuditForUser(AppDbContext db, AppUser actor, string action, string entityType, string entityId, string details) =>
    db.AuditLogs.Add(new AuditLog { ActorId = actor.Id, ActorName = actor.FullName, ActorRole = actor.Role, Action = action, Entity = $"{entityType} {entityId}", Details = details });
static void AddNotification(AppDbContext db, Guid userId, string title, string body, string type) =>
    db.Notifications.Add(new Notification { UserId = userId, Title = title, Message = body, Type = type });
static string[] ReadStrings(string json)
{
    try { return JsonSerializer.Deserialize<string[]>(json) ?? []; }
    catch (JsonException) { return []; }
}
static string UploadDirectory(IConfiguration config) =>
    Path.GetFullPath(config["Upload:Directory"] ?? Path.Combine(AppContext.BaseDirectory, "uploads"));
static async Task<bool> IsGroupMember(AppDbContext db, Guid userId, Guid groupId, CancellationToken ct) =>
    await db.GroupMembers.AnyAsync(m => m.StudentId == userId && m.GroupId == groupId && m.Status == "active", ct);
static async Task<bool> IsAssignedAdvisor(AppDbContext db, Guid userId, Guid groupId, CancellationToken ct) =>
    await db.AdvisorAssignments.AnyAsync(a => a.AdvisorId == userId && a.GroupId == groupId && a.EndedAt == null, ct);
static async Task<bool> CanAccessGroup(AppDbContext db, ClaimsPrincipal user, Guid groupId, CancellationToken ct) =>
    user.IsInRole("admin") ||
    (user.IsInRole("student") && await IsGroupMember(db, UserId(user), groupId, ct)) ||
    (user.IsInRole("advisor") && await IsAssignedAdvisor(db, UserId(user), groupId, ct));

public sealed record BootstrapRequest(string Name, string Email, string Password, string BootstrapKey);
public sealed record LoginRequest(string Email, string Password);
public sealed record AccountStudentRequest(string Name, string Email, string Password, string RegNo, string Program, int Semester, string Department = "");
public sealed record StudentPatch(string? Name, string? Email, string? RegNo, string? Program, int? Semester, bool? IsActive);
public sealed record AccountAdvisorRequest(string Name, string Email, string Password, string Designation, string Department, string Specialization, int MaxGroups);
public sealed record AdvisorPatch(string? Name, string? Email, string? Designation, string? Department, string? Specialization, int? MaxGroups, bool? IsActive);
public sealed record CreateGroupRequest(string Name, List<Guid> MemberIds, Guid? AdvisorId);
public sealed record ProposalDecisionRequest(string Note, Guid? AdvisorId);
public sealed record AssignAdvisorRequest(Guid AdvisorId, string Reason);
public sealed record ProposeGroupRequest(string Title, string Domain, string Summary, List<string> Objectives, List<string> MemberRegNos);
public sealed record InvitationRequest(string RegNo, string Context);
public sealed record ProjectPatch(string? Title, string? Domain, string? Description, List<string>? Objectives, string? Methodology);
public sealed record MilestoneRequest(string Title, string Description, DateTimeOffset DueDate);
public sealed record MilestoneCompletionRequest(bool Completed);
public sealed record ReviewRequest(string Decision, string Comment);
public sealed record EvaluationRequest(Dictionary<string, int> Scores, string Remarks);
public sealed record AssistantRequest(string Question);
public sealed record SessionRequest(string Name, DateOnly StartDate, DateOnly EndDate);
public sealed record DeadlineRequest(Guid SessionId, string Type, string Title, DateTimeOffset DueDate, string Description);
public sealed record GuidelineRequest(string Title, string Category, string Content);
public sealed record GuidelineUpdateRequest(string Content);
public sealed record AnnouncementRequest(string Audience, string Title, string Body);
