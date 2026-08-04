// firebase.js에서 실시간 데이터 구독 함수 가져오기
import { subscribeRiverData } from "./firebase.js";


// ========================================
// 전역 변수
// ========================================

let riverData = [];

let pollutionChart = null;
let trashChart = null;


// ========================================
// 숫자 변환
// ========================================

function toNumber(value) {

    const number = Number(value);

    return Number.isFinite(number) ? number : 0;
}


// ========================================
// 오염도 계산
// ========================================

function calculatePollution(data) {

    let score = 0;

    const plastic = toNumber(data.plastic);
    const can = toNumber(data.can);
    const paper = toNumber(data.paper);
    const ph = toNumber(data.ph);
    const ammonia = toNumber(data.ammonia);

    // 쓰레기 점수
    score += plastic * 3;
    score += can * 2;
    score += paper;

    // pH 점수
    if (ph < 6.5) {

        score += 20;

    } else if (ph < 7) {

        score += 10;
    }

    // 암모니아 점수
    score += ammonia * 40;

    // 최소 0점, 최대 100점
    return Math.max(
        0,
        Math.min(Math.round(score), 100)
    );
}


// ========================================
// 데이터 정렬
// ========================================

function getTimestamp(data) {

    // Firestore Timestamp가 있는 경우
    if (
        data.createdAt &&
        typeof data.createdAt.toMillis === "function"
    ) {

        return data.createdAt.toMillis();
    }

    // timestamp가 숫자로 들어온 경우
    if (Number.isFinite(Number(data.timestamp))) {

        return Number(data.timestamp);
    }

    // 날짜 문자열이 들어온 경우
    const parsedTime = Date.parse(data.time);

    if (!Number.isNaN(parsedTime)) {

        return parsedTime;
    }

    return 0;
}


function sortRiverData(dataList) {

    return [...dataList].sort((a, b) => {

        const timeA = getTimestamp(a);
        const timeB = getTimestamp(b);

        // 타임스탬프가 있으면 타임스탬프로 정렬
        if (timeA !== 0 || timeB !== 0) {

            return timeA - timeB;
        }

        // 타임스탬프가 없으면 time 문자열로 정렬
        return String(a.time ?? "").localeCompare(
            String(b.time ?? ""),
            "ko"
        );
    });
}


// ========================================
// 오늘 날짜 표시
// ========================================

function updateCurrentDate() {

    const now = new Date();

    const year = now.getFullYear();

    const month = String(
        now.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        now.getDate()
    ).padStart(2, "0");

    const hour = String(
        now.getHours()
    ).padStart(2, "0");

    const minute = String(
        now.getMinutes()
    ).padStart(2, "0");

    const currentDate =
        document.getElementById("currentDate");

    if (currentDate) {

        currentDate.textContent =
            `${year}.${month}.${day} ${hour}:${minute}`;
    }
}


// 페이지 실행 시 날짜 표시
updateCurrentDate();

// 1분마다 날짜와 시간 갱신
setInterval(updateCurrentDate, 60000);


// ========================================
// 상태 표시
// ========================================

function updatePollutionStatus(score) {

    const pollutionStatus =
        document.querySelector("#pollutionValue + span");

    if (!pollutionStatus) {

        return;
    }

    if (score >= 80) {

        pollutionStatus.textContent = "위험";
        pollutionStatus.className = "danger";

    } else if (score >= 50) {

        pollutionStatus.textContent = "주의";
        pollutionStatus.className = "warning";

    } else {

        pollutionStatus.textContent = "정상";
        pollutionStatus.className = "normal";
    }
}


// ========================================
// 상단 카드 업데이트
// ========================================

function updateCards(latest) {

    const pollutionScore =
        calculatePollution(latest);

    document.getElementById(
        "pollutionValue"
    ).textContent = `${pollutionScore}점`;

    document.getElementById(
        "phValue"
    ).textContent =
        latest.ph ?? "-";

    document.getElementById(
        "ammoniaValue"
    ).textContent =
        latest.ammonia !== undefined
            ? `${latest.ammonia} ppm`
            : "-";

    document.getElementById(
        "timeValue"
    ).textContent =
        latest.time ?? "-";

    updatePollutionStatus(pollutionScore);
}


// ========================================
// 관리자 페이지 업데이트
// ========================================

function updateAdminPage(latest) {

    const pollutionScore =
        calculatePollution(latest);

    document.getElementById(
        "adminPollution"
    ).textContent =
        `${pollutionScore}점`;

    document.getElementById(
        "adminPh"
    ).textContent =
        latest.ph ?? "-";

    document.getElementById(
        "adminAmmonia"
    ).textContent =
        latest.ammonia !== undefined
            ? `${latest.ammonia} ppm`
            : "-";

    document.getElementById(
        "adminTime"
    ).textContent =
        latest.time ?? "-";
}


// ========================================
// HTML 안전 처리
// ========================================

function escapeHTML(value) {

    return String(value ?? "-")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


// ========================================
// 최근 탐지 기록 테이블
// ========================================

function updateTable(dataList) {

    const tableBody =
        document.getElementById("tableBody");

    if (!tableBody) {

        return;
    }

    tableBody.innerHTML = "";

    // 최근 데이터가 위에 표시되도록 역순 출력
    [...dataList]
        .reverse()
        .forEach(data => {

            const row =
                document.createElement("tr");

            row.innerHTML = `
                <td>${escapeHTML(data.time)}</td>
                <td>${escapeHTML(data.location)}</td>
                <td>${toNumber(data.plastic)}</td>
                <td>${toNumber(data.can)}</td>
                <td>${toNumber(data.paper)}</td>
                <td>${escapeHTML(data.ph)}</td>
                <td>${escapeHTML(data.ammonia)}</td>
                <td>${calculatePollution(data)}</td>
            `;

            tableBody.appendChild(row);
        });
}


// ========================================
// 오염도 변화 그래프
// ========================================

function updatePollutionChart(dataList) {

    const canvas =
        document.getElementById("pollutionChart");

    if (!canvas) {

        return;
    }

    // 기존 그래프가 있으면 삭제
    if (pollutionChart) {

        pollutionChart.destroy();
    }

    pollutionChart = new Chart(canvas, {

        type: "line",

        data: {

            labels: dataList.map(data =>
                data.time ?? "-"
            ),

            datasets: [{

                label: "오염도",

                data: dataList.map(data =>
                    calculatePollution(data)
                ),

                borderColor: "#4A90E2",

                backgroundColor:
                    "rgba(74, 144, 226, 0.15)",

                fill: true,

                tension: 0.35,

                borderWidth: 3,

                pointRadius: 5,

                pointHoverRadius: 7
            }]
        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            scales: {

                y: {

                    beginAtZero: true,

                    max: 100,

                    ticks: {

                        stepSize: 20
                    }
                }
            },

            plugins: {

                legend: {

                    display: false
                },

                tooltip: {

                    callbacks: {

                        label(context) {

                            return `오염도: ${context.raw}점`;
                        }
                    }
                }
            }
        }
    });
}


// ========================================
// 쓰레기 종류 비율 그래프
// ========================================

function updateTrashChart(dataList) {

    const canvas =
        document.getElementById("trashChart");

    if (!canvas) {

        return;
    }

    const totalPlastic =
        dataList.reduce(
            (sum, data) =>
                sum + toNumber(data.plastic),
            0
        );

    const totalCan =
        dataList.reduce(
            (sum, data) =>
                sum + toNumber(data.can),
            0
        );

    const totalPaper =
        dataList.reduce(
            (sum, data) =>
                sum + toNumber(data.paper),
            0
        );

    // 기존 그래프가 있으면 삭제
    if (trashChart) {

        trashChart.destroy();
    }

    trashChart = new Chart(canvas, {

        type: "doughnut",

        data: {

            labels: [
                "플라스틱",
                "캔",
                "종이"
            ],

            datasets: [{

                data: [
                    totalPlastic,
                    totalCan,
                    totalPaper
                ],

                backgroundColor: [
                    "#4A90E2",
                    "#7EC8E3",
                    "#A5D8FF"
                ],

                borderWidth: 0
            }]
        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            cutout: "60%",

            plugins: {

                legend: {

                    position: "bottom"
                }
            }
        }
    });
}


// ========================================
// 전체 화면 업데이트
// ========================================

function updateDashboard(dataList) {

    if (!Array.isArray(dataList)) {

        console.error(
            "Firestore 데이터 형식이 배열이 아닙니다.",
            dataList
        );

        return;
    }

    if (dataList.length === 0) {

        showEmptyState();

        return;
    }

    riverData = sortRiverData(dataList);

    const latest =
        riverData[riverData.length - 1];

    updateCards(latest);

    updateAdminPage(latest);

    updateTable(riverData);

    updatePollutionChart(riverData);

    updateTrashChart(riverData);

    console.log(
        "대시보드 데이터 업데이트 완료:",
        riverData
    );
}


// ========================================
// 데이터가 없을 때 화면 처리
// ========================================

function showEmptyState() {

    document.getElementById(
        "pollutionValue"
    ).textContent = "-";

    document.getElementById(
        "phValue"
    ).textContent = "-";

    document.getElementById(
        "ammoniaValue"
    ).textContent = "-";

    document.getElementById(
        "timeValue"
    ).textContent = "-";

    document.getElementById(
        "adminPollution"
    ).textContent = "-";

    document.getElementById(
        "adminPh"
    ).textContent = "-";

    document.getElementById(
        "adminAmmonia"
    ).textContent = "-";

    document.getElementById(
        "adminTime"
    ).textContent = "-";

    const tableBody =
        document.getElementById("tableBody");

    tableBody.innerHTML = `
        <tr>
            <td colspan="8">
                저장된 측정 데이터가 없습니다.
            </td>
        </tr>
    `;
}


// ========================================
// 새로고침 버튼
// ========================================

const refreshButton =
    document.querySelector(".refresh-btn");

if (refreshButton) {

    refreshButton.addEventListener(
        "click",
        () => location.reload()
    );
}


const refreshAdminButton =
    document.getElementById("refreshAdmin");

if (refreshAdminButton) {

    refreshAdminButton.addEventListener(
        "click",
        () => location.reload()
    );
}


// ========================================
// CSV 다운로드
// ========================================

function escapeCSV(value) {

    const text = String(value ?? "");

    return `"${text.replaceAll('"', '""')}"`;
}


function downloadCSV() {

    if (riverData.length === 0) {

        alert("다운로드할 데이터가 없습니다.");

        return;
    }

    const header = [
        "시간",
        "위치",
        "플라스틱",
        "캔",
        "종이",
        "pH",
        "암모니아",
        "오염도"
    ];

    const rows = riverData.map(data => [

        data.time ?? "",

        data.location ?? "",

        toNumber(data.plastic),

        toNumber(data.can),

        toNumber(data.paper),

        data.ph ?? "",

        data.ammonia ?? "",

        calculatePollution(data)
    ]);

    const csvContent = [

        header.map(escapeCSV).join(","),

        ...rows.map(row =>
            row.map(escapeCSV).join(",")
        )

    ].join("\n");

    // UTF-8 BOM을 넣어 Excel 한글 깨짐 방지
    const blob = new Blob(

        ["\uFEFF" + csvContent],

        {
            type:
                "text/csv;charset=utf-8;"
        }
    );

    const url =
        URL.createObjectURL(blob);

    const link =
        document.createElement("a");

    link.href = url;

    link.download =
        `riverData_${new Date()
            .toISOString()
            .slice(0, 10)}.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);
}


const downloadCSVButton =
    document.getElementById("downloadCSV");

if (downloadCSVButton) {

    downloadCSVButton.addEventListener(
        "click",
        downloadCSV
    );
}


// ========================================
// Firestore 실시간 데이터 구독
// ========================================

subscribeRiverData(dataList => {

    updateDashboard(dataList);
});