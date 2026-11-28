using AutoMapper;
using BBU_SYSTEM.DTOs;
using BBU_SYSTEM.Helper;
using BBU_SYSTEM.Models;
using BBU_SYSTEM.Repository;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace BBU_SYSTEM.Controllers;

[Authorize]
[Route("course")]
public class CourseController(ICampusDbContext campusDbContext,IMapper mapper, IHttpContextAccessor context)
    : Controller
{
    private readonly string _campus = context.HttpContext?.User.FindFirst("CampusKey")?.Value ?? "pp";

    [HttpGet("get-course-list")]
    public IActionResult GetCourseList()
    {
        var db = campusDbContext.DbContext(_campus);
        var courses = db.TblCourses.AsQueryable();

        return Json(new
        {
            data = courses.ToList()
        });
    }

    [HttpPost("get-courses")]
    public IActionResult GetCourses()
    {
        var draw = Request.Form["draw"].FirstOrDefault();
        var start = Request.Form["start"].FirstOrDefault();
        var length = Request.Form["length"].FirstOrDefault();
        var searchValue = Request.Form["search[value]"].FirstOrDefault();

        var pageSize = length != null ? Convert.ToInt32(length) : 0;
        var skip = start != null ? Convert.ToInt32(start) : 0;

        var db = campusDbContext.DbContext(_campus);
        var courses = db.TblCourses.AsQueryable();
        if (!string.IsNullOrEmpty(searchValue)) courses = courses.Where(c => c.CourseFullName!.Contains(searchValue));

        var recordsTotal = courses.Count();
        var data = courses.Skip(skip).Take(pageSize).ToList();

        return Json(new
        {
            draw,
            recordsFiltered = recordsTotal,
            recordsTotal,
            data
        });
    }

    [HttpPost("save-changes")]
    public async Task<IActionResult> SaveCourses(CourseDto courseDto)
    {
        try
        {
            if (!ModelState.IsValid)
            {
                var errors = ModelState
                    .Values
                    .SelectMany(v => v.Errors)
                    .Select(e => e.ErrorMessage)
                    .ToList();
                return new ServerResponse().BadRequest(errors);
            }
            var db = campusDbContext.DbContext(_campus);
            var checkCourse = await db.TblCourses.FindAsync(courseDto.CourseId);
            if (checkCourse != null)
            {
                mapper.Map(courseDto, checkCourse);
                db.TblCourses.Update(checkCourse);
                await db.SaveChangesAsync();
                return new ServerResponse().Success("Update course success");
            }

            var newData = mapper.Map<CourseDto, Course>(courseDto);
            await db.TblCourses.AddAsync(newData);
            await db.SaveChangesAsync();
            return new ServerResponse().Success("Add Course success");
        }
        catch (Exception e)
        {
            return new ServerResponse().ErrorInternal(e);
        }
    }

    [HttpDelete("delete/{courseId:int}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteCourse(
        [FromRoute] int courseId,
        CancellationToken cancellationToken)
    {
        var response = new ServerResponse();

        if (courseId <= 0)
        {
            return response.BadRequest("Invalid course ID.");
        }

        try
        {
            var db = campusDbContext.DbContext(_campus);
            var course = await db.TblCourses
                .FirstOrDefaultAsync(c => c.CourseId == courseId, cancellationToken);

            if (course is null)
            {
                return response.NotFound("Course not found.");
            }

            db.TblCourses.Remove(course);
            await db.SaveChangesAsync(cancellationToken);

            return response.Success(msg: "Course deleted successfully.");
        }
        catch (DbUpdateConcurrencyException)
        {
            return response.BadRequest("The course changed or was already deleted. Refresh the list and try again.");
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 547 })
        {
            return response.BadRequest("This course is linked to other records and cannot be deleted.");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return response.ErrorInternal(ex);
        }
    }
}
