// Continuing Education - shared by all four tabs
const cePrompt = "Enter a student ID or name to see results.";
const ceSelected = {};
let ceHistoryCourse = null;

// Clear DataTable
function ceClear(id) {
    if ($.fn.DataTable.isDataTable(id)) {
        $(id).DataTable().clear().destroy();
    }

    $(id).removeData("ceUrl ceError");
}

// Get selected row
function ceRow(id, element) {
    if (!$.fn.DataTable.isDataTable(id)) return;

    let tr = $(element).closest("tr");

    if (tr.hasClass("child")) {
        tr = tr.prev();
    }

    return $(id).DataTable().row(tr).data();
}

// Keep pink row selection
function ceHighlight(id, element) {
    let tr = $(element).closest("tr");

    if (tr.hasClass("child")) {
        tr = tr.prev();
    }

    $(id).find("tbody tr").removeClass("highlight");

    tr.addClass("highlight");
}

// Shared AJAX request
function ceAjax(id, url, students = false, prepare = null) {
    let pending = null;
    let closed = false;

    function cancel() {
        const previous = pending;

        pending = null;

        previous?.abort();
    }

    $(id).one("destroy.dt", function () {
        closed = true;
        cancel();
    });

    return function (request, done) {
        if (closed) return;

        cancel();

        const empty = {
            draw: request.draw,
            recordsTotal: 0,
            recordsFiltered: 0,
            data: []
        };

        $(id).removeData("ceError");

        // Only load students when searching
        if (students) {
            const term = (request.search?.value || "").trim();

            if (!term) {
                done(empty);
                return;
            }

            request.search.value = term;
        }

        if (prepare) {
            prepare(request);
        }

        const xhr = $.ajax({
            url: url,
            type: "POST",
            dataType: "json",
            data: request
        });

        pending = xhr;

        function failed(message) {
            const text = message || "Unable to load data.";

            $(id).data("ceError", text);

            done(empty);

            ShowToastError(text);
        }

        return xhr.done(function (json) {
            if (pending !== xhr) return;

            if (!Array.isArray(json?.data)) {
                failed(json?.status?.message);
                return;
            }

            done(json);

        }).fail(function (response, status) {
            if (pending === xhr && status !== "abort") {
                failed(response.responseJSON?.status?.message);
            }

        }).always(function () {
            if (pending === xhr) {
                pending = null;
            }
        });
    };
}

// Shared student list for all four tabs
function ceStudentList(id, counter, url, load, clearDetails) {
    const table = $(id);

    if (!table.length) return;

    function reset() {
        ceSelected[id] = "";

        clearDetails();
    }

    reset();

    ceClear(id);

    table.DataTable({
        processing: true,
        serverSide: true,
        responsive: true,
        stateSave: false,
        searching: true,
        pageLength: 10,
        info: false,
        searchDelay: 500,

        language: {
            searchPlaceholder: "Student ID or name",
            emptyTable: cePrompt,
            zeroRecords: "No students match your search."
        },

        ajax: ceAjax(id, url, true),

        columns: [
            { data: "studentId" },
            { data: "studentName" },
            { data: "sex" },
            {
                data: "dateOfBirth",
                render: value => formatDate(value)
            }
        ],

        rowCallback: function (row, student) {
            const key = String(
                student.studentId ?? ""
            ).trim();

            $(row).toggleClass(
                "highlight",
                !!key && key === ceSelected[id]
            );
        },

        drawCallback: function () {
            const api = this.api();

            const info = api.page.info();

            const body = $(api.table().body());

            // Clear previous details when student disappears
            if (
                ceSelected[id] &&
                !body.find("tr.highlight").length
            ) {
                reset();
            }

            const message = api.search().trim()
                ? "No students match your search."
                : cePrompt;

            body.find("td.dataTables_empty, td.dt-empty")
                .text(table.data("ceError") || message);

            // Update student count
            const first = info.end ? info.start + 1 : 0;

            $(counter).text(
                "Showing " + first +
                " to " + info.end +
                " of " + info.recordsDisplay
            );
        },

        initComplete: function () {
            const api = this.api();

            const input = $(api.table().container())
                .find('input[type="search"]');

            // Immediately clear results when search is empty
            input.on("input.ce search.ce", function () {
                if (!this.value.trim() && api.search()) {
                    api.search("").draw();
                }
            });
        }
    });

    // Student row selection
    table.off("click.ceStudent")
        .on("click.ceStudent", "tbody tr", function () {
            const student = ceRow(id, this);

            const key = String(
                student?.studentId ?? ""
            ).trim();

            if (!key) return;

            clearDetails();

            ceSelected[id] = key;

            ceHighlight(id, this);

            load(key);
        });
}

// Shared detail DataTable
function ceDetails(id, url, columns, options = {}, prepare = null) {
    if (
        $.fn.DataTable.isDataTable(id) &&
        $(id).data("ceUrl") === url
    ) {
        $(id).DataTable().ajax.reload();
        return;
    }

    ceClear(id);

    $(id).data("ceUrl", url).DataTable({
        processing: true,
        serverSide: true,
        responsive: true,
        stateSave: false,

        ajax: ceAjax(id, url, false, prepare),

        columns: columns,

        ...options
    });
}

// Shared action buttons
function ceActions(buttonClass, allowDelete = false) {
    return {
        data: null,
        orderable: false,
        searchable: false,
        className: "text-center",

        render: function () {
            const icon = allowDelete
                ? "fas fa-edit"
                : "fa-solid fa-pen-to-square";

            let html =
                '<button type="button" class="btn btn-warning btn-sm ' +
                buttonClass + '">' +
                '<i class="' + icon + '"></i>' +
                '</button>';

            if (allowDelete) {
                html +=
                    ' <button type="button" ' +
                    'class="btn btn-danger btn-sm btnDeleteReExamPaymentDetail">' +
                    '<i class="fa-solid fa-trash"></i>' +
                    '</button>';
            }

            return html;
        }
    };
}

// Shared close modal
function ceClose(button, form, modal) {
    $(document).on("click", button, function (e) {
        e.preventDefault();

        $(form)[0]?.reset();

        $(modal).modal("hide");
    });
}

// Shared save function
function ceSave(form, url, onSuccess, validate = null) {
    $(document).on("submit", form, function (e) {
        e.preventDefault();

        const current = $(this);

        if (
            current.data("saving") ||
            (validate && !validate())
        ) {
            return;
        }

        const data = current.serialize();

        const buttons = current.find(":submit").add(
            $("button[form='" + this.id + "']")
        ).filter(":enabled");

        current.data("saving", true);

        buttons.prop("disabled", true);

        $.ajax({
            url: url,
            type: "POST",
            data: data

        }).done(function (res) {
            if (String(res.status?.code) === "200") {
                ShowToastSuccess(
                    res.status.message || "Saved successfully!"
                );

                if (current.serialize() === data) {
                    onSuccess();
                }
            } else {
                ShowToastError(
                    res.status?.message || "Save failed."
                );
            }

        }).fail(function (xhr) {
            ShowToastError(
                xhr.responseJSON?.status?.message ||
                "Server error."
            );

        }).always(function () {
            current.removeData("saving");

            buttons.prop("disabled", false);
        });
    });
}

//==================================================
// TAB 1 - Other University Students
//==================================================

function fetchStudentOtherUniversity() {
    ceStudentList(
        "#tblStudentOtherUniversity",
        "#studentCountText",
        "/student/get-students-other-university",
        GetOtherUniversityScore,
        clearOtherUniversityScores
    );
}

function clearOtherUniversityScores() {
    ceSelected["#tblStudentOtherUniversity"] = "";

    ceClear("#tblOtherUniversityScore");
}

function GetOtherUniversityScore(studentId) {
    if (
        !studentId ||
        studentId !== ceSelected["#tblStudentOtherUniversity"]
    ) {
        return;
    }

    ceDetails(
        "#tblOtherUniversityScore",

        "/scores/GetExternalScore/" +
        encodeURIComponent(studentId),

        [
            {
                data: "externalScoreId",
                visible: false
            },
            { data: "termNo" },
            { data: "courseName" },
            { data: "total" },
            { data: "grade" },

            ceActions("btnEditExternalScore")
        ]
    );
}

// Edit external score
$(document).on(
    "click",
    "#tblOtherUniversityScore .btnEditExternalScore",
    function (e) {
        e.preventDefault();

        const row = ceRow("#tblOtherUniversityScore", this);

        if (!row) return;

        $("#ExternalScoreModal .modal-title")
            .text("Edit External Score");

        $("#externalScore_ExternalScoreId")
            .val(row.externalScoreId);

        $("#externalScore_StudentId")
            .val(row.studentId);

        $("#externalScore_TermNo")
            .val(row.termNo);

        $("#externalScore_CourseCode")
            .val(row.courseCode);

        $("#externalScore_CourseName")
            .val(row.courseName);

        $("#externalScore_CourseNameInKhmer")
            .val(row.courseNameInKhmer);

        $("#externalScore_Credit")
            .val(row.credit);

        $("#externalScore_Total")
            .val(row.total);

        $("#externalScore_Grade")
            .val(row.grade);

        $("#externalScore_YearStart")
            .val(row.yearStart);

        $("#externalScore_YearEnd")
            .val(row.yearEnd);

        $("#ExternalScoreModal").modal("show");
    }
);

// Close external score
ceClose(
    "#btnCloseExternalScore",
    "#externalScoreForm",
    "#ExternalScoreModal"
);

// Save external score
ceSave(
    "#externalScoreForm",
    "/scores/save-external-score",
    function () {
        const id = $("#externalScore_StudentId").val();

        $("#ExternalScoreModal").modal("hide");

        GetOtherUniversityScore(id);
    }
);

//==================================================
// TAB 2 - Student Re-Exam
//==================================================

const cePaymentId =
    "#reExamPaymentDetail_StudentReexamPaymentId";

function ceResetSubject() {
    $("#reExamPaymentDetail_CourseId")
        .val("")
        .trigger("change");

    $("#reExamPaymentDetail_TermNo, #reExamPaymentDetail_Time")
        .val(1);
}

// Search student only
function fetchStudentReExam() {
    ceStudentList(
        "#tblStudentReExam",
        "#studentReExamCountText",
        "/student/get-all-student-re-exam-payment",

        GetReExamPayment,

        function () {
            ceClear("#tblReExamPaymentDetail");

            ceClear("#tblInvoice");

            $(cePaymentId).val("");

            ceResetSubject();
        }
    );
}

// Load invoice
function GetReExamPayment(studentId) {
    if (!studentId) return;

    ceDetails(
        "#tblInvoice",

        "/payment/get-student-re-exam-payments/" +
        encodeURIComponent(studentId),

        [
            { data: "invoiceNo" },

            {
                data: "invoiceDate",
                render: value => formatDate(value)
            },

            { data: "paid" },
            { data: "note" }
        ]
    );
}

// Select invoice
$("#tblInvoice").on("click", "tbody tr", function () {
    const row = ceRow("#tblInvoice", this);

    const id =
        row?.studentReExamPaymentId ??
        row?.studentReexamPaymentId;

    if (!id) return;

    ceHighlight("#tblInvoice", this);

    $(cePaymentId).val(id);

    GetReExamPaymentDetail(id);
});

// Load invoice details
function GetReExamPaymentDetail(id) {
    if (!id || String(id) !== $(cePaymentId).val()) {
        return;
    }

    ceDetails(
        "#tblReExamPaymentDetail",

        "/payment/get-student-re-exam-payments-detail/" +
        encodeURIComponent(id),

        [
            { data: "courseFullName" },
            { data: "termNo" },
            { data: "time" },

            ceActions(
                "btnEditReExamPaymentDetail",
                true
            )
        ]
    );
}

// Load course dropdown
function GetReExamCourses() {
    const course = $("#reExamPaymentDetail_CourseId");

    course.empty().append(
        new Option("-- Select Subject --", "")
    );

    $.post("/payment/get-courses")
        .done(function (res) {
            (res.data || []).forEach(function (item) {
                course.append(
                    new Option(
                        item.courseFullName,
                        item.courseId
                    )
                );
            });

            course.trigger("change");

        }).fail(function () {
        ShowToastError("Cannot load subject.");
    });
}

// Edit payment detail
$(document).on(
    "click",
    "#tblReExamPaymentDetail .btnEditReExamPaymentDetail",
    function () {
        const row = ceRow("#tblReExamPaymentDetail", this);

        if (!row) return;

        $("#editReExamPaymentDetail_StudentReexamPaymentDetailId")
            .val(
                row.studentReexamPaymentDetailId ??
                row.studentReExamPaymentDetailId
            );

        $("#editReExamPaymentDetail_StudentReexamPaymentId")
            .val($(cePaymentId).val());

        $("#editReExamPaymentDetail_CourseId")
            .html($("#reExamPaymentDetail_CourseId").html())
            .val(row.courseId)
            .trigger("change");

        $("#editReExamPaymentDetail_TermNo")
            .val(row.termNo);

        $("#editReExamPaymentDetail_Time")
            .val(row.time);

        $("#ReExamPaymentDetailModal").modal("show");
    }
);

// Close payment detail modal
ceClose(
    "#btnCloseEditReExamPaymentDetail",
    "#editReExamPaymentDetailForm",
    "#ReExamPaymentDetailModal"
);

// Update payment detail
ceSave(
    "#editReExamPaymentDetailForm",
    "/payment/save-re-exam-payment-detail",

    function () {
        const id =
            $("#editReExamPaymentDetail_StudentReexamPaymentId")
                .val();

        $("#ReExamPaymentDetailModal").modal("hide");

        GetReExamPaymentDetail(id);
    }
);

// Add payment detail
ceSave(
    "#reExamPaymentDetailForm",
    "/payment/save-re-exam-payment-detail",

    function () {
        GetReExamPaymentDetail($(cePaymentId).val());

        ceResetSubject();
    },

    function () {
        const id = $(cePaymentId).val();

        if (id && id !== "0") {
            return true;
        }

        ShowToastError("Please select invoice first.");

        return false;
    }
);

// Delete payment detail
$(document).on(
    "click",
    "#tblReExamPaymentDetail .btnDeleteReExamPaymentDetail",
    function () {
        const row = ceRow("#tblReExamPaymentDetail", this);

        const id =
            row?.studentReexamPaymentDetailId ??
            row?.studentReExamPaymentDetailId;

        const payment = $(cePaymentId).val();

        if (!id) {
            return ShowToastError("Cannot get detail ID.");
        }

        if (!confirm("Are you sure you want to delete this subject?")) {
            return;
        }

        $.ajax({
            url: "/payment/delete-re-exam-payment-detail/" +
                encodeURIComponent(id),

            type: "DELETE"

        }).done(function (res) {
            if (String(res.status?.code) === "200") {
                ShowToastSuccess(
                    res.status.message || "Deleted successfully!"
                );

                GetReExamPaymentDetail(payment);
            } else {
                ShowToastError(
                    res.status?.message || "Delete failed."
                );
            }

        }).fail(function () {
            ShowToastError("Delete failed.");
        });
    }
);

//==================================================
// TAB 3 - Student Re-Exam History
//==================================================

function fetchStudentReExamHistory() {
    ceStudentList(
        "#tblExamScoreHistory",
        "#studentReExamHistoryCountText",
        "/student/get-all-student-re-exam-history",

        GetFailScore,

        function () {
            ceHistoryCourse = null;

            ceClear("#tblShoreHistory");

            ceClear("#tblStudentMark");
        }
    );
}

// Calculate total score
function ceTotal(row) {
    return Number(row.midTermScore || 0) +
        Number(row.finalScore || 0);
}

// Display grade
function ceGrade(data, type, row) {
    return ceTotal(row) >= 60
        ? '<button type="button" class="btn btn-success btn-sm">Pass</button>'
        : '<button type="button" class="btn btn-danger btn-sm">Fail</button>';
}

// Shared mark columns
function ceMarks() {
    const score = value => Number(value || 0).toFixed(2);

    return [
        { data: "termNo" },
        { data: "courseFullName" },

        {
            data: "midTermScore",
            render: score
        },

        {
            data: "finalScore",
            render: score
        },

        {
            data: null,

            render: function (data, type, row) {
                return ceTotal(row).toFixed(2);
            }
        },

        {
            data: null,
            render: ceGrade
        }
    ];
}

const ceWide = {
    responsive: false,
    autoWidth: false,
    scrollX: true,
    scrollCollapse: true
};

// Load failed courses
function GetFailScore(studentId) {
    if (
        !studentId ||
        studentId !== ceSelected["#tblExamScoreHistory"]
    ) {
        return;
    }

    ceDetails(
        "#tblStudentMark",

        "/scores/GetComplementFailedCourseScores/" +
        encodeURIComponent(studentId),

        [
            ...ceMarks(),

            ceActions("btnEditStudentMark")
        ],

        ceWide
    );
}

// Select student mark
$("#tblStudentMark").on("click", "tbody tr", function () {
    const row = ceRow("#tblStudentMark", this);

    if (!row?.courseId) return;

    ceHighlight("#tblStudentMark", this);

    GetScoreHistory(
        ceSelected["#tblExamScoreHistory"],
        row.courseId
    );
});

// Load score history
function GetScoreHistory(studentId, courseId) {
    if (
        !studentId ||
        !courseId ||
        studentId !== ceSelected["#tblExamScoreHistory"]
    ) {
        return;
    }

    ceHistoryCourse = String(courseId);

    ceDetails(
        "#tblShoreHistory",

        "/scores/get-score-history/" +
        encodeURIComponent(studentId) + "/" +
        encodeURIComponent(courseId),

        [
            ...ceMarks(),

            {
                data: "time",
                render: value => value || ""
            },

            ceActions("btnEditScoreHistory")
        ],

        {
            ...ceWide,

            paging: false,
            searching: false,
            lengthChange: false,
            info: false,
            ordering: false
        },

        function (request) {
            request.start = 0;

            request.length = 1000;

            request.search.value = "";
        }
    );
}

// Fill score modal
function ceFillMark(prefix, row) {
    $(prefix + "StudentId").val(
        row.studentId ??
        ceSelected["#tblExamScoreHistory"]
    );

    $(prefix + "CourseId")
        .val(row.courseId);

    $(prefix + "TermNo")
        .val(row.termNo);

    $(prefix + "CourseName")
        .val(row.courseFullName || row.courseId);

    $(prefix + "TermNoDisplay")
        .val(row.termNo);

    $(prefix + "MidTermScore")
        .val(row.midTermScore);

    $(prefix + "FinalScore")
        .val(row.finalScore);
}

// Edit student mark
$(document).on(
    "click",
    "#tblStudentMark .btnEditStudentMark",
    function () {
        const row = ceRow("#tblStudentMark", this);

        if (!row) return;

        $("#studentMark_ComplementFailedCourseScoreId")
            .val(row.scoreId);

        ceFillMark("#studentMark_", row);

        $("#StudentMarkModal").modal("show");
    }
);

// Close student mark
ceClose(
    "#btnCloseStudentMark",
    "#studentMarkForm",
    "#StudentMarkModal"
);

// Save student mark
ceSave(
    "#studentMarkForm",
    "/scores/save-complement-failed-course-score",

    function () {
        const student = $("#studentMark_StudentId").val();

        const course = $("#studentMark_CourseId").val();

        $("#StudentMarkModal").modal("hide");

        GetFailScore(student);

        if (course === ceHistoryCourse) {
            GetScoreHistory(student, course);
        }
    }
);

// Edit score history
$(document).on(
    "click",
    "#tblShoreHistory .btnEditScoreHistory",
    function () {
        const row = ceRow("#tblShoreHistory", this);

        const id =
            row?.scoreHistoryId ||
            row?.ScoreHistoryId;

        if (!id || Number(id) <= 0) {
            return ShowToastError(
                "Cannot get Score History ID."
            );
        }

        $("#scoreHistory_ScoreHistoryId")
            .val(id);

        $("#scoreHistory_Time")
            .val(row.time || 1);

        ceFillMark("#scoreHistory_", row);

        $("#ScoreHistoryModal").modal("show");
    }
);

// Close score history
ceClose(
    "#btnCloseScoreHistory",
    "#scoreHistoryForm",
    "#ScoreHistoryModal"
);

// Save score history
ceSave(
    "#scoreHistoryForm",
    "/scores/save/score-history",

    function () {
        const student = $("#scoreHistory_StudentId").val();

        const course = $("#scoreHistory_CourseId").val();

        $("#ScoreHistoryModal").modal("hide");

        if (course === ceHistoryCourse) {
            GetScoreHistory(student, course);
        }
    }
);

//==================================================
// TAB 4 - Complementation
//==================================================

// Determine selected range
function ceRange(id) {
    if (Number(id) === 2) {
        return "ComplementOrientedCourse";
    }

    if (Number(id) === 3) {
        return "ComplementFailedCourse";
    }

    return "ComplementSemester";
}

// Search complementation students
function fetchStudentComplementation(id) {
    ceStudentList(
        "#tblComplementationStudent",

        "#studentComplementationCountText",

        "/student/GetAll" +
        ceRange(id) +
        "Students",

        function (studentId) {
            GetComplementScore(id, studentId);
        },

        function () {
            ceClear("#tblComplementationScore");
        }
    );
}

// Load complementation scores
function GetComplementScore(id, studentId) {
    if (!studentId) return;

    ceDetails(
        "#tblComplementationScore",

        "/scores/Get" +
        ceRange(id) +
        "Scores/" +
        encodeURIComponent(studentId),

        [
            { data: "termNo" },

            { data: "courseFullName" },

            { data: "midTermScore" },

            { data: "finalScore" },

            {
                data: null,
                render: ceGrade
            }
        ]
    );
}

// Range buttons
$("#rangeButtons").on("click", "button", function (e) {
    e.preventDefault();

    $("#rangeButtons button")
        .removeClass("btn-primary")
        .addClass("btn-outline-primary");

    $(this)
        .removeClass("btn-outline-primary")
        .addClass("btn-primary");

    fetchStudentComplementation(this.value);
});

//==================================================
// Initialize all four tabs
//==================================================

$(function () {
    fetchStudentOtherUniversity();

    fetchStudentReExam();

    fetchStudentReExamHistory();

    fetchStudentComplementation(
        $("#rangeButtons .btn-primary").val() || 1
    );

    GetReExamCourses();

    // Adjust table columns when switching tabs
    $("#custom-tabs-four-tab").on(
        "shown.bs.tab",
        "a",
        function () {
            const panel = document.getElementById(
                this.getAttribute("aria-controls")
            );

            $(panel).find("table").each(function () {
                if (!$.fn.DataTable.isDataTable(this)) {
                    return;
                }

                const api = $(this).DataTable();

                api.columns.adjust();

                if (api.responsive) {
                    api.responsive.recalc();
                }
            });
        }
    );
});