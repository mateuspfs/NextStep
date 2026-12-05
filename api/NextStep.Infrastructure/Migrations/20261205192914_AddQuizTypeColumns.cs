using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace NextStep.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddQuizTypeColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Modality",
                table: "Quizzes",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "Múltipla Escolha (Quiz)");

            migrationBuilder.AddColumn<string>(
                name: "QuestionType",
                table: "QuizQuestions",
                type: "character varying(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "mc");

            migrationBuilder.AddColumn<int>(
                name: "OrderIndex",
                table: "QuizOptions",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Modality",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "QuestionType",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "OrderIndex",
                table: "QuizOptions");
        }
    }
}
