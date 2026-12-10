namespace FypManagement.Api.Infrastructure;

public static class DotEnv
{
    public static void Load()
    {
        var directories = new[]
        {
            Directory.GetCurrentDirectory(),
            AppContext.BaseDirectory
        };

        foreach (var start in directories)
        {
            var directory = new DirectoryInfo(start);
            while (directory is not null)
            {
                var path = Path.Combine(directory.FullName, ".env");
                if (File.Exists(path))
                {
                    foreach (var line in File.ReadLines(path))
                    {
                        var trimmed = line.Trim();
                        if (trimmed.Length == 0 || trimmed.StartsWith('#') || !trimmed.Contains('='))
                            continue;

                        var separator = trimmed.IndexOf('=');
                        var key = trimmed[..separator].Trim();
                        var value = trimmed[(separator + 1)..].Trim();
                        if (key.Length == 0 || Environment.GetEnvironmentVariable(key) is not null)
                            continue;

                        if (value.Length >= 2 &&
                            ((value[0] == '"' && value[^1] == '"') ||
                             (value[0] == '\'' && value[^1] == '\'')))
                            value = value[1..^1];

                        Environment.SetEnvironmentVariable(key, value);
                    }

                    return;
                }

                directory = directory.Parent;
            }
        }
    }
}
