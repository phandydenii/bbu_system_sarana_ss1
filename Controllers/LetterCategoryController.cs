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
[Route("letter-category")]
public class LetterCategoryController(
    ICampusDbContext campusDbContext,
    IMapper mapper,
    IHttpContextAccessor context)
    : Controller
{
    private readonly string _campus = context.HttpContext?.User.FindFirst("CampusKey")?.Value ?? "pp";

    [HttpPost("get-letter-category")]
    public IActionResult Gets(bool isAll = false)
    {
        try
        {
            var draw = Request.Form["draw"].FirstOrDefault();
            var start = Request.Form["start"].FirstOrDefault();
            var length = Request.Form["length"].FirstOrDefault();
            var searchValue = Request.Form["search[value]"].FirstOrDefault();

            var pageSize = length != null ? Convert.ToInt32(length) : 0;
            var skip = start != null ? Convert.ToInt32(start) : 0;
            var db = campusDbContext.DbContext(_campus);
            var query = db.TblLetterCategory.AsQueryable();

            if (isAll)
                return new ServerResponse().Success(query.ToList());

            if (!string.IsNullOrEmpty(searchValue))
                query = query.Where(x => x.CategoryName!.Contains(searchValue)).AsQueryable();
            var recordsTotal = query.Count();
            var data = query.Skip(skip).Take(pageSize).ToList();

            return Json(new
            {
                draw,
                recordsFiltered = recordsTotal,
                recordsTotal,
                data
            });
        }
        catch (Exception e)
        {
            return new ServerResponse().ErrorInternal(e);
        }
    }

    [HttpPost("post-letter-category")]
    public async Task<IActionResult> Post(LetterCategoryDto? letterCategory)
    {
        if (letterCategory == null)
            return new ServerResponse().BadRequest();
        try
        {
            var db = campusDbContext.DbContext(_campus);
            if (letterCategory.CategoryId == 0)
            {
                var data = mapper.Map<LetterCategoryDto, LetterCategory>(letterCategory);
                await db.TblLetterCategory.AddAsync(data);
                await db.SaveChangesAsync();
                return new ServerResponse().Success();
            }
            var dataExist = await db.TblLetterCategory.Where(x => x.CategoryId == letterCategory.CategoryId)
                .FirstOrDefaultAsync();
            if (dataExist == null)
                return new ServerResponse().BadRequest();
            mapper.Map(letterCategory, dataExist);
            db.TblLetterCategory.Update(dataExist);
            await db.SaveChangesAsync();
            return new ServerResponse().Success();
        }
        catch (Exception ex)
        {
            return new ServerResponse().ErrorInternal(ex);
        }
    }

    [HttpPost("delete/{categoryId:int}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(
        [FromRoute] int categoryId,
        CancellationToken cancellationToken)
    {
        if (categoryId <= 0)
        {
            return new ServerResponse().BadRequest("Invalid letter category ID.");
        }

        try
        {
            var db = campusDbContext.DbContext(_campus);
            var category = await db.TblLetterCategory
                .FirstOrDefaultAsync(x => x.CategoryId == categoryId, cancellationToken);

            if (category is null)
            {
                return new ServerResponse().NotFound("Letter category not found in this campus.");
            }

            db.TblLetterCategory.Remove(category);
            await db.SaveChangesAsync(cancellationToken);

            return new ServerResponse().Success(
                new { categoryId }, "Letter category deleted successfully.");
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new
            {
                status = new
                {
                    code = "409",
                    message = "The letter category changed. Refresh the list and try again."
                }
            });
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 547 })
        {
            return Conflict(new
            {
                status = new
                {
                    code = "409",
                    message = "A database constraint prevents deleting this letter category."
                }
            });
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return new ServerResponse().ErrorInternal(ex);
        }
    }
}
