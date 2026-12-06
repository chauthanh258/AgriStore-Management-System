using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriStore.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddCustomerPointsSegmentsAndCostSnapshots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "UnitCostSnapshot",
                table: "OrderDetails",
                type: "numeric(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Segment",
                table: "Customers",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "LoyaltyPointTransactions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CustomerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ChangePoints = table.Column<int>(type: "integer", nullable: false),
                    BalanceAfter = table.Column<int>(type: "integer", nullable: false),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    CreatedBy = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoyaltyPointTransactions", x => x.Id);
                    table.CheckConstraint("CK_LoyaltyPointTransactions_BalanceAfter", "\"BalanceAfter\" >= 0");
                    table.CheckConstraint("CK_LoyaltyPointTransactions_ChangePoints", "\"ChangePoints\" <> 0");
                    table.ForeignKey(
                        name: "FK_LoyaltyPointTransactions_Customers_CustomerId",
                        column: x => x.CustomerId,
                        principalTable: "Customers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LoyaltyPointTransactions_Users_CreatedBy",
                        column: x => x.CreatedBy,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LoyaltyPointTransactions_CreatedBy",
                table: "LoyaltyPointTransactions",
                column: "CreatedBy");

            migrationBuilder.CreateIndex(
                name: "IX_LoyaltyPointTransactions_CustomerId_CreatedAt_Id",
                table: "LoyaltyPointTransactions",
                columns: new[] { "CustomerId", "CreatedAt", "Id" });

            migrationBuilder.Sql(
                """
                INSERT INTO "LoyaltyPointTransactions"
                    ("Id", "CustomerId", "ChangePoints", "BalanceAfter", "Reason", "CreatedBy", "CreatedAt")
                SELECT gen_random_uuid(), "Id", "LoyaltyPoints", "LoyaltyPoints",
                       'Opening balance before loyalty ledger', NULL, CURRENT_TIMESTAMP
                FROM "Customers"
                WHERE "LoyaltyPoints" > 0;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LoyaltyPointTransactions");

            migrationBuilder.DropColumn(
                name: "UnitCostSnapshot",
                table: "OrderDetails");

            migrationBuilder.DropColumn(
                name: "Segment",
                table: "Customers");
        }
    }
}
