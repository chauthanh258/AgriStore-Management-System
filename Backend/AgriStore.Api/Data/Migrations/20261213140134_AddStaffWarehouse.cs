using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriStore.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddStaffWarehouse : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "WarehouseId",
                table: "Users",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_WarehouseId",
                table: "Users",
                column: "WarehouseId");

            migrationBuilder.AddForeignKey(
                name: "FK_Users_Warehouses_WarehouseId",
                table: "Users",
                column: "WarehouseId",
                principalTable: "Warehouses",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.Sql(
                """
                UPDATE "Users" AS user_row
                SET "WarehouseId" = (
                    SELECT warehouse."Id"
                    FROM "Warehouses" AS warehouse
                    WHERE warehouse."IsActive"
                    ORDER BY warehouse."IsDefault" DESC, warehouse."Name", warehouse."Id"
                    LIMIT 1
                )
                WHERE user_row."WarehouseId" IS NULL
                  AND EXISTS (
                      SELECT 1
                      FROM "UserRoles" AS user_role
                      JOIN "Roles" AS role ON role."Id" = user_role."RoleId"
                      WHERE user_role."UserId" = user_row."Id"
                        AND role."NormalizedName" IN ('MANAGER', 'STAFF')
                  );
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Users_Warehouses_WarehouseId",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Users_WarehouseId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "WarehouseId",
                table: "Users");
        }
    }
}
