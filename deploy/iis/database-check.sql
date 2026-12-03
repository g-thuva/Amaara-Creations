-- READ ONLY. Run against the explicitly selected trial database after migration.
SELECT DB_NAME() AS DatabaseName, SERVERPROPERTY('ProductVersion') AS SqlVersion;
SELECT type_desc, CAST(SUM(size) * 8.0 / 1024 AS decimal(18,2)) AS AllocatedMiB,
       CAST(SUM(CASE WHEN type = 0 THEN FILEPROPERTY(name, 'SpaceUsed') ELSE NULL END) * 8.0 / 1024 AS decimal(18,2)) AS UsedDataMiB
FROM sys.database_files GROUP BY type_desc;
SELECT MigrationId, ProductVersion FROM dbo.__EFMigrationsHistory ORDER BY MigrationId;
SELECT COUNT(*) AS Users FROM dbo.Users;
SELECT COUNT(*) AS Roles FROM dbo.Roles;
SELECT COUNT(*) AS RoleMemberships FROM dbo.UserRoles;
SELECT COUNT(*) AS Products FROM dbo.Products;
SELECT COUNT(*) AS Orders FROM dbo.Orders;
