#nullable enable
using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace App.Generated.Endpoints;

public static partial class GeneratedEndpoints
{
    private record Plan(int Status, string[] Steps, string? Guard);
    public static void MapGeneratedApi(WebApplication app)
    {
        app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));
        app.MapPost("/api/auth/login", () => Results.StatusCode(503));
        var root = app.Environment.ContentRootPath;
        var plans = JsonSerializer.Deserialize<Dictionary<string, Plan>>(
            File.ReadAllText(Path.Combine(root, "api.json")), JsonSerializerOptions.Web)!;
        var connection = new SqliteConnectionStringBuilder {
            DataSource = Path.Combine(root, "database.sqlite"), ForeignKeys = true
        }.ToString();
        foreach (var (key, plan) in plans)
        {
            var route = key.Split(' ', 2);
            app.MapMethods(route[1].Replace("/:id", "/{id}"), [route[0]],
                (HttpRequest request) => Execute(request, plan, connection));
        }
    }

    private static async Task<IResult> Execute(HttpRequest request, Plan plan, string connection)
    {
        var secret = Environment.GetEnvironmentVariable("DBSTUDIO_API_TOKEN")?.Trim();
        if (string.IsNullOrEmpty(secret)) return Results.StatusCode(503);
        if (!CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(request.Headers.Authorization.ToString()),
            Encoding.UTF8.GetBytes("Bearer " + secret))) return Results.Unauthorized();
        object data = new {};
        if (request.ContentLength > 0 || request.Headers.ContainsKey("Transfer-Encoding"))
        {
            try { data = await JsonSerializer.DeserializeAsync<JsonElement>(request.Body); }
            catch (JsonException) { return Results.BadRequest(); }
        }
        var input = JsonSerializer.Serialize(new {
            id = request.RouteValues["id"]?.ToString(), data, search = request.Query["search"].ToString()
        });
        try
        {
            using var db = new SqliteConnection(connection);
            db.Open();
            using var tx = db.BeginTransaction(deferred: HttpMethods.IsGet(request.Method));
            string? Run(string sql)
            {
                using var command = db.CreateCommand();
                command.Transaction = tx;
                command.CommandText = sql;
                if (sql.Contains(":input")) command.Parameters.AddWithValue(":input", input);
                return command.ExecuteScalar() as string;
            }
            if (plan.Guard is not null && Run(plan.Guard) is string reason)
                return Results.UnprocessableEntity(new { reason_code = reason });
            string? result = null;
            foreach (var sql in plan.Steps) result = Run(sql);
            if (result is null) return Results.NotFound();
            tx.Commit();
            return plan.Status == 204 ? Results.NoContent() :
                Results.Text(result, "application/json", statusCode: plan.Status);
        }
        catch (SqliteException e) when (e.SqliteErrorCode == 19)
        {
            return Results.StatusCode(HttpMethods.IsDelete(request.Method) ? 409 : 400);
        }
    }
}
