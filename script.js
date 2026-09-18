// firebase.js에서 실시간 데이터 구독 함수 가져오기
import {
    subscribeRiverData,
    subscribeSensorData,
    loginUser,
    logoutUser,
    observeAuth,
    checkAdmin,
    assignManager,
    getManagerAssignments
} from "./firebase.js";

// ========================================
// 전역 변수
// ========================================

let riverData = [];
let sensorData = [];

let pollutionChart = null;
let trashChart = null;


// ========================================
// 숫자 변환
// ========================================

function toNumber(value) {

    const number = Number(value);

    return Number.isFinite(number) ? number : 0;
}

function calculatePollution(data) {

    // =========================
    // 1. 쓰레기 점수
    // =========================
    const trashScore =
        toNumber(data.paper) * 1 +
        toNumber(data.metal) * 2 +
        toNumber(data.plastic) * 4 +
        toNumber(data.glass) * 4 +
        toNumber(data.other) * 5;


    // =========================
    // 2. pH 점수
    // =========================
    let phScore = 0;

    if (
        data.ph !== undefined &&
        data.ph !== null
    ) {

        const ph = toNumber(data.ph);

        if (ph < 6.0 || ph > 9.0) {
            phScore = 20;
        }
        else if (ph < 6.5 || ph > 8.5) {
            phScore = 10;
        }
    }


    // =========================
    // 3. 암모니아 점수
    // =========================
    let ammoniaScore = 0;

    if (
        data.ammonia !== undefined &&
        data.ammonia !== null
    ) {

        const ammonia =
            toNumber(data.ammonia);

        if (ammonia >= 1.0) {
            ammoniaScore = 20;
        }
        else if (ammonia >= 0.5) {
            ammoniaScore = 10;
        }
        else if (ammonia >= 0.2) {
            ammoniaScore = 5;
        }
    }


    // =========================
    // 4. 최종 오염도
    // =========================
    const finalScore =
        trashScore +
        phScore +
        ammoniaScore;

    return Math.max(
        0,
        Math.min(
            Math.round(finalScore),
            100
        )
    );
}

// ========================================
// 데이터 정렬
// ========================================

function getTimestamp(data) {

    if (
        data.timestamp &&
        typeof data.timestamp.toMillis === "function"
    ) {
        return data.timestamp.toMillis();
    }

    if (
        data.createdAt &&
        typeof data.createdAt.toMillis === "function"
    ) {
        return data.createdAt.toMillis();
    }

    if (Number.isFinite(Number(data.timestamp))) {
        return Number(data.timestamp);
    }

    const parsedTime = Date.parse(data.time);

    if (!Number.isNaN(parsedTime)) {
        return parsedTime;
    }

    return 0;
}

function findClosestSensorData(riverItem) {

    if (sensorData.length === 0) {
        return null;
    }

    const riverTime = getTimestamp(riverItem);

    if (riverTime === 0) {
        return null;
    }

    let closestSensor = null;
    let smallestDifference = Infinity;

    sensorData.forEach(sensor => {

        const sensorTime = getTimestamp(sensor);

        if (sensorTime === 0) {
            return;
        }

        const difference =
            Math.abs(riverTime - sensorTime);

        if (difference < smallestDifference) {

            smallestDifference = difference;
            closestSensor = sensor;
        }
    });

    // 너무 멀리 떨어진 센서값은 연결하지 않음
    // 현재는 60초
    const MAX_TIME_DIFFERENCE = 60 * 1000;

    if (smallestDifference > MAX_TIME_DIFFERENCE) {
        return null;
    }

    return closestSensor;
}


function formatTime(data) {

    if (
        data.timestamp &&
        typeof data.timestamp.toDate === "function"
    ) {
        return data.timestamp
            .toDate()
            .toLocaleString("ko-KR");
    }

    if (
        data.createdAt &&
        typeof data.createdAt.toDate === "function"
    ) {
        return data.createdAt
            .toDate()
            .toLocaleString("ko-KR");
    }

    function formatTime(data) {

    if (
        data.timestamp &&
        typeof data.timestamp.toDate === "function"
    ) {
        return data.timestamp
            .toDate()
            .toLocaleString("ko-KR");
    }

    if (
        data.createdAt &&
        typeof data.createdAt.toDate === "function"
    ) {
        return data.createdAt
            .toDate()
            .toLocaleString("ko-KR");
    }

    return data.time ?? "-";
}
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

    if (score >= 31) {

        pollutionStatus.textContent = "위험";
        pollutionStatus.className = "danger";

    } else if (score >= 11) {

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

    console.log("updateCards 받은 값:", latest);
    console.log("pH:", latest.ph);
    console.log("암모니아:", latest.ammonia);

    const pollutionScore =
        calculatePollution(latest);

    const pollutionValue =
        document.getElementById("pollutionValue");

    const phValue =
        document.getElementById("phValue");

    const ammoniaValue =
        document.getElementById("ammoniaValue");

    const timeValue =
        document.getElementById("timeValue");


    if (pollutionValue) {
        pollutionValue.textContent =
            `${pollutionScore}점`;
    }

    if (phValue) {
        phValue.textContent =
            latest.ph !== undefined
                ? latest.ph
                : "-";
    }

    if (ammoniaValue) {
        ammoniaValue.textContent =
            latest.ammonia !== undefined
                ? `${latest.ammonia} ppm`
                : "-";
    }

    if (timeValue) {
        timeValue.textContent =
            formatTime(latest);
    }

    console.log(
    "화면 pH:",
    document.getElementById("phValue")?.textContent
);

console.log(
    "화면 암모니아:",
    document.getElementById("ammoniaValue")?.textContent
);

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

    [...dataList]
        .reverse()
        .forEach(data => {

            // riverData와 시간상 가장 가까운 sensorData 찾기
            const matchedSensor =
                findClosestSensorData(data);

            const mergedData = {
                ...data,

                ph: matchedSensor?.ph,
                ammonia: matchedSensor?.ammonia
            };

            const row =
                document.createElement("tr");

            row.innerHTML = `
                <td>${escapeHTML(formatTime(data))}</td>
                <td>${escapeHTML(data.location)}</td>
                <td>${toNumber(data.plastic)}</td>
                <td>${toNumber(data.metal)}</td>
                <td>${toNumber(data.paper)}</td>
                <td>${escapeHTML(mergedData.ph)}</td>
                <td>${escapeHTML(mergedData.ammonia)}</td>
                <td>${calculatePollution(mergedData)}</td>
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
    formatTime(data)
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

    const totalMetal =
    dataList.reduce(
        (sum, data) =>
            sum + toNumber(data.metal),
        0
    );

    const totalPaper =
        dataList.reduce(
            (sum, data) =>
                sum + toNumber(data.paper),
            0
        );

    const totalGlass =
    dataList.reduce(
        (sum, data) =>
            sum + toNumber(data.glass),
        0
    );

const totalOther =
    dataList.reduce(
        (sum, data) =>
            sum + toNumber(data.other),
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
    "금속",
    "종이",
    "유리",
    "기타"
],

            datasets: [{

               data: [
    totalPlastic,
    totalMetal,
    totalPaper,
    totalGlass,
    totalOther
],

                backgroundColor: [
    "#4A90E2",
    "#7EC8E3",
    "#A5D8FF",
    "#90CAF9",
    "#B0BEC5"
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


function updateAdminStatus() {

    // =========================
    // 카메라 최근 탐지
    // =========================

    const cameraStatus =
        document.getElementById("cameraStatus");

    const cameraLastSeen =
        document.getElementById("cameraLastSeen");


    if (riverData.length > 0) {

        const latestRiver =
            riverData[riverData.length - 1];

        if (cameraStatus) {
            cameraStatus.textContent = "연결됨";
        }

        if (cameraLastSeen) {
            cameraLastSeen.textContent =
                `최근 탐지: ${formatTime(latestRiver)}`;
        }

    } else {

        if (cameraStatus) {
            cameraStatus.textContent = "데이터 없음";
        }

        if (cameraLastSeen) {
            cameraLastSeen.textContent = "-";
        }
    }


    // =========================
    // 센서 최근 수신
    // =========================

    const sensorStatus =
        document.getElementById("sensorStatus");

    const sensorLastSeen =
        document.getElementById("sensorLastSeen");


    if (sensorData.length > 0) {

        const latestSensor =
            sensorData[sensorData.length - 1];

        if (sensorStatus) {
            sensorStatus.textContent = "연결됨";
        }

        if (sensorLastSeen) {
            sensorLastSeen.textContent =
                `최근 수신: ${formatTime(latestSensor)}`;
        }

    } else {

        if (sensorStatus) {
            sensorStatus.textContent = "데이터 없음";
        }

        if (sensorLastSeen) {
            sensorLastSeen.textContent = "-";
        }
    }


    // =========================
    // 오늘 탐지된 쓰레기
    // =========================

    const today = new Date();

    const todayRiverData =
        riverData.filter(data => {

            const timestamp =
                getTimestamp(data);

            if (!timestamp) {
                return false;
            }

            const date =
                new Date(timestamp);

            return (
                date.getFullYear() === today.getFullYear() &&
                date.getMonth() === today.getMonth() &&
                date.getDate() === today.getDate()
            );
        });


    const todayTrash =
        todayRiverData.reduce((sum, data) => {

            return sum +
                toNumber(data.plastic) +
                toNumber(data.metal) +
                toNumber(data.paper) +
                toNumber(data.glass) +
                toNumber(data.other);

        }, 0);


    const todayTrashCount =
        document.getElementById("todayTrashCount");

    if (todayTrashCount) {
        todayTrashCount.textContent =
            `${todayTrash}개`;
    }


    // =========================
    // 최근 오염도
    // =========================

    const todayPollution =
        document.getElementById("todayPollution");


    if (
        todayPollution &&
        riverData.length > 0
    ) {

        const latestRiver =
            riverData[riverData.length - 1];

        const latestSensor =
            sensorData.length > 0
                ? sensorData[sensorData.length - 1]
                : {};

        const merged = {
            ...latestRiver,
            ph: latestSensor.ph,
            ammonia: latestSensor.ammonia
        };

        const score =
            calculatePollution(merged);

        todayPollution.textContent =
            `현재 오염도 ${score}점`;
    }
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
const latestRiver =
    riverData[riverData.length - 1];

const latestSensor =
    sensorData.length > 0
        ? sensorData[sensorData.length - 1]
        : {};

const latest = {
    ...latestRiver,
    ph: latestSensor.ph,
    ammonia: latestSensor.ammonia,
    timestamp: latestSensor.timestamp
};

console.log("최종 최신 데이터:", latest);

updateCards(latest);
//updateAdminPage(latest);

console.log(
    "합쳐진 최신 데이터:",
    latest
);

// 여기 중요
updateCards(latest);
//updateAdminPage(latest);

    updateTable(riverData);

    updatePollutionChart(riverData);

    updateTrashChart(riverData);

    console.log(
        "대시보드 데이터 업데이트 완료:",
        riverData
    );

    updateTable(riverData);
    updatePollutionChart(riverData);
    updateTrashChart(riverData);

    // 관리자 현황 업데이트
    updateAdminStatus();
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

    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="8">
                    저장된 측정 데이터가 없습니다.
                </td>
            </tr>
        `;
    }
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
        "금속",
        "종이",
        "pH",
        "암모니아",
        "오염도"
    ];

    const rows = riverData.map(data => [

        formatTime(data),

        data.location ?? "",

        toNumber(data.plastic),

        toNumber(data.metal),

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

subscribeSensorData(dataList => {

    sensorData = sortRiverData(dataList);

    console.log(
        "센서 데이터 업데이트:",
        sensorData
    );

    if (riverData.length > 0) {
        updateDashboard(riverData);
    }
});

// ========================================
// 로그인 시스템
// ========================================

const loginPage =
    document.getElementById("loginPage");

const dashboardPage =
    document.getElementById("dashboardPage");

const loginButton =
    document.getElementById("loginButton");

const logoutButton =
    document.getElementById("logoutButton");

const loginEmail =
    document.getElementById("loginEmail");

const loginPassword =
    document.getElementById("loginPassword");

const loginMessage =
    document.getElementById("loginMessage");


// 로그인 버튼
if (loginButton) {

    loginButton.addEventListener(
        "click",

        async () => {

            const email =
                loginEmail.value.trim();

            const password =
                loginPassword.value;

            if (!email || !password) {

                loginMessage.textContent =
                    "이메일과 비밀번호를 입력하세요.";

                return;
            }

            try {

                await loginUser(
                    email,
                    password
                );

                loginMessage.textContent = "";

            }
            catch (error) {

                console.error(
                    "로그인 오류:",
                    error
                );

                loginMessage.textContent =
                    "이메일 또는 비밀번호를 확인하세요.";
            }
        }
    );
}


// 로그아웃 버튼
if (logoutButton) {

    logoutButton.addEventListener(
        "click",

        async (event) => {

            event.preventDefault();

            try {

                await logoutUser();

            }
            catch (error) {

                console.error(
                    "로그아웃 오류:",
                    error
                );
            }
        }
    );
}


// ========================================
// 로그인 상태 확인
// ========================================

observeAuth(async user => {

    const adminMenu =
        document.getElementById("adminMenu");

    const adminSection =
        document.querySelector(".admin-section");

    // =====================================
    // 1. 로그인하지 않은 일반 사용자
    // =====================================
    if (!user) {

        console.log("비로그인 일반 사용자");

        // 일반 대시보드 표시
        if (dashboardPage) {
            dashboardPage.style.display = "flex";
        }

        // 로그인 화면 숨김
        if (loginPage) {
            loginPage.style.display = "none";
        }

        // 관리자 메뉴 숨김
        if (adminMenu) {
            adminMenu.style.display = "none";
        }

        // 관리자 페이지 숨김
        if (adminSection) {
            adminSection.style.display = "none";
        }

        // 로그아웃 버튼 숨김
        if (logoutButton) {
            logoutButton.style.display = "none";
        }

        return;
    }


    // =====================================
    // 2. 로그인한 사용자
    // =====================================

    console.log("로그인 사용자:", user.email);

    // 로그인 화면 숨기기
    if (loginPage) {
        loginPage.style.display = "none";
    }

    // 대시보드 표시
    if (dashboardPage) {
        dashboardPage.style.display = "flex";
    }

    // 관리자 여부 확인
    const isAdmin = await checkAdmin(user.uid);

    console.log("현재 UID:", user.uid);
    console.log("관리자 여부:", isAdmin);


    // =====================================
    // 3. 관리자
    // =====================================
    if (isAdmin) {

        console.log("관리자 계정");

        // 관리자 메뉴 표시
        if (adminMenu) {
            adminMenu.style.display = "block";
        }

        // 로그아웃 버튼 표시
        if (logoutButton) {
            logoutButton.style.display = "block";
        }

    }

    // =====================================
    // 4. 로그인했지만 관리자가 아님
    // =====================================
    else {

        console.log("일반 사용자 계정");

        if (adminMenu) {
            adminMenu.style.display = "none";
        }

        if (adminSection) {
            adminSection.style.display = "none";
        }

        if (logoutButton) {
            logoutButton.style.display = "block";
        }
    }
});

// ========================================
// 관리자 로그인 화면 열기
// ========================================

const settingsMenu =
    document.getElementById("settingsMenu");

if (settingsMenu) {

    settingsMenu.addEventListener("click", (event) => {

        event.preventDefault();

        // 대시보드 숨기기
        if (dashboardPage) {
            dashboardPage.style.display = "none";
        }

        // 로그인 화면 표시
        if (loginPage) {
            loginPage.style.display = "flex";
        }

    });
}

// ========================================
// 관리자 페이지 전환
// ========================================

const adminMenu =
    document.getElementById("adminMenu");

const adminSection =
    document.querySelector(".admin-section");

const cardsSection =
    document.querySelector(".cards");

const chartsSection =
    document.querySelector(".charts");

const tableSection =
    document.querySelector(".table-section");


if (adminMenu) {

    adminMenu.addEventListener("click", (event) => {

        event.preventDefault();

        // 일반 대시보드 숨기기
        if (cardsSection) {
            cardsSection.style.display = "none";
        }

        if (chartsSection) {
            chartsSection.style.display = "none";
        }

        if (tableSection) {
            tableSection.style.display = "none";
        }

        // 관리자 페이지 표시
        if (adminSection) {
            adminSection.style.display = "block";
        }
        loadManagerAssignments();
    });
}

// ========================================
// 대시보드 페이지 전환
// ========================================

const dashboardMenu =
    document.getElementById("dashboardMenu");

if (dashboardMenu) {

    dashboardMenu.addEventListener("click", (event) => {

        event.preventDefault();

        // 관리자 페이지 숨기기
        if (adminSection) {
            adminSection.style.display = "none";
        }

        // 일반 대시보드 다시 표시
        if (cardsSection) {
            cardsSection.style.display = "grid";
        }

        if (chartsSection) {
            chartsSection.style.display = "grid";
        }

        if (tableSection) {
            tableSection.style.display = "block";
        }
    });
}

// ========================================
// 담당자 배정
// ========================================

const assignButtons =
    document.querySelectorAll(".assign-btn");


assignButtons.forEach(button => {

    button.addEventListener("click", async () => {

        const zone =
            button.dataset.zone;

        const select =
            document.getElementById(
                `managerSelect${zone}`
            );

        const manager =
            select.value;


        if (!manager) {

            alert("담당자를 선택하세요.");

            return;
        }


        try {

            await assignManager(
                zone,
                manager
            );

            const managerText =
                document.getElementById(
                    `manager${zone}`
                );

            if (managerText) {
                managerText.textContent = manager;
            }

            alert(
                `충북대 ${zone} 담당자가 ${manager}(으)로 배정되었습니다.`
            );

        }
        catch (error) {

            console.error(
                "담당자 배정 오류:",
                error
            );

            alert("담당자 배정에 실패했습니다.");
        }
    });
});

// ========================================
// 기존 담당자 배정 불러오기
// ========================================

async function loadManagerAssignments() {

    try {

        const assignments =
            await getManagerAssignments();


        ["A", "B", "C"].forEach(zone => {

            const data =
                assignments[zone];

            if (!data) {
                return;
            }


            const managerText =
                document.getElementById(
                    `manager${zone}`
                );

            const managerSelect =
                document.getElementById(
                    `managerSelect${zone}`
                );


            if (managerText) {

                managerText.textContent =
                    data.manager || "미배정";
            }


            if (
                managerSelect &&
                data.manager
            ) {

                managerSelect.value =
                    data.manager;
            }

        });

    }
    catch (error) {

        console.error(
            "담당자 정보 불러오기 오류:",
            error
        );
    }
}