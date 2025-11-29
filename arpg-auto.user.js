// ==UserScript==
// @name         크래커 소각기 (ARPG 자동진행)
// @version      1.0.2
// @description  템퍼몽키로 사용하는 크랙 ARPG 자동진행 확장프로그램.
// @author       sep91
// @match        https://crack.wrtn.ai/arpg/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=cracks.co.kr
// @downloadURL  https://raw.githubusercontent.com/sep91/ARPG_CI/main/arpg-auto.user.js
// @updateURL    https://raw.githubusercontent.com/sep91/ARPG_CI/main/arpg-auto.user.js
// ==/UserScript==
/* jshint esversion: 6 */

(function() {
    'use strict';

    // ★ 설정값
    const CLICKS_PER_SESSION = 10;        // 한 번 켜졌을 때 몇 번 누르고 새로고침 할지
    const CLICK_INTERVAL = 30000;         // 30초 (ms 단위)
    const INITIAL_DELAY = 5000;           // 페이지 로딩 후 첫 클릭 대기 시간 (5초)
    const CRACKER_COST = 55;              // 1회당 크래커 비용

    // ★ 스타일 설정
    const style = document.createElement('style');
    style.innerHTML = `
        .jimin-flash {
            animation: flash-animation 0.3s ease-out;
            border-color: #ff4757 !important;
            box-shadow: 0 0 20px #ff4757 !important;
        }
        @keyframes flash-animation {
            0% { background-color: #2f3542; }
            50% { background-color: #57606f; }
            100% { background-color: #2f3542; }
        }
    `;
    document.head.appendChild(style);

    // ★ UI 생성
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.bottom = '20px';
    container.style.right = '20px';
    container.style.zIndex = '9999';
    container.style.backgroundColor = '#1e272e';
    container.style.color = 'white';
    container.style.padding = '15px';
    container.style.borderRadius = '12px';
    container.style.boxShadow = '0 6px 15px rgba(0,0,0,0.6)';
    container.style.fontFamily = 'sans-serif';
    container.style.border = '2px solid #ff6b81';
    container.style.minWidth = '240px'; // UI 깨짐 방지 위해 약간 넓힘
    container.style.textAlign = 'center';

    const title = document.createElement('div');
    title.innerHTML = '🔥 <b>크래커 소각기</b>';
    title.style.marginBottom = '10px';
    title.style.fontSize = '16px';
    title.style.color = '#ff6b81';
    container.appendChild(title);

    const inputGoal = document.createElement('input');
    inputGoal.type = 'number';
    inputGoal.placeholder = '목표 횟수 (0=무한)';
    inputGoal.style.width = '100%';
    inputGoal.style.boxSizing = 'border-box';
    inputGoal.style.padding = '6px';
    inputGoal.style.marginBottom = '5px';
    inputGoal.style.borderRadius = '4px';
    inputGoal.style.border = '1px solid #57606f';
    inputGoal.style.backgroundColor = '#2f3542';
    inputGoal.style.color = '#fff';
    inputGoal.style.textAlign = 'center';
    container.appendChild(inputGoal);

    const statusBox = document.createElement('div');
    statusBox.innerText = '대기 중...';
    statusBox.style.padding = '10px';
    statusBox.style.backgroundColor = '#2f3542';
    statusBox.style.borderRadius = '6px';
    statusBox.style.marginBottom = '10px';
    statusBox.style.fontSize = '12px';
    statusBox.style.color = '#ced6e0';
    statusBox.style.lineHeight = '1.6'; // 줄간격 넓힘
    statusBox.style.textAlign = 'left'; // 왼쪽 정렬
    container.appendChild(statusBox);

    const btnGroup = document.createElement('div');
    btnGroup.style.display = 'flex';
    btnGroup.style.gap = '8px';

    const startBtn = document.createElement('button');
    startBtn.innerText = '가동';
    startBtn.style.flex = '1';
    startBtn.style.padding = '8px';
    startBtn.style.cursor = 'pointer';
    startBtn.style.backgroundColor = '#2ed573';
    startBtn.style.color = 'white';
    startBtn.style.border = 'none';
    startBtn.style.borderRadius = '6px';
    startBtn.style.fontWeight = 'bold';

    const stopBtn = document.createElement('button');
    stopBtn.innerText = '중지';
    stopBtn.style.flex = '1';
    stopBtn.style.padding = '8px';
    stopBtn.style.cursor = 'pointer';
    stopBtn.style.backgroundColor = '#ff4757';
    stopBtn.style.color = 'white';
    stopBtn.style.border = 'none';
    stopBtn.style.borderRadius = '6px';
    stopBtn.style.fontWeight = 'bold';

    btnGroup.appendChild(startBtn);
    btnGroup.appendChild(stopBtn);
    container.appendChild(btnGroup);
    document.body.appendChild(container);

    // ★ 로직 구현
    let timer = null;
    let sessionClicks = 0;

    const Storage = {
        get isRunning() { return localStorage.getItem('arpg_running') === 'true'; },
        set isRunning(val) { localStorage.setItem('arpg_running', val); },

        get totalPerformed() { return parseInt(localStorage.getItem('arpg_total_performed') || '0'); },
        set totalPerformed(val) { localStorage.setItem('arpg_total_performed', val); },

        get targetGoal() { return parseInt(localStorage.getItem('arpg_target_goal') || '0'); },
        set targetGoal(val) { localStorage.setItem('arpg_target_goal', val); }
    };

    function flashUI() {
        container.classList.add('jimin-flash');
        setTimeout(() => container.classList.remove('jimin-flash'), 300);
    }

    // ★ UI 업데이트
    function updateStatus(customMsg = null) {
        const goal = Storage.targetGoal;
        const total = Storage.totalPerformed;
        const currentCost = total * CRACKER_COST;

        // 목표 예상 비용 계산
        let goalDisplay = goal > 0 ? `${goal}회` : '무한';
        let estimatedCost = goal > 0 ? ` = -${(goal * CRACKER_COST).toLocaleString()} C` : '';

        // 기본 HTML 구성
        let statusHTML = `
            ${sessionClicks} / ${CLICKS_PER_SESSION} (새로고침 카운트)<br>
            누적수: ${total}회<br>
            목표수: ${goalDisplay}${estimatedCost}<br>
            현재 소모: <b style="color:#ff6b81">-${currentCost.toLocaleString()} C</b>
        `;

        if (customMsg) {
            statusBox.innerHTML = `<span style="color:#70a1ff">${customMsg}</span><br><br>` + statusHTML;
        } else {
            statusBox.innerHTML = statusHTML;
        }

        if (Storage.isRunning) {
            statusBox.style.borderColor = '#7bed9f'; // 테두리 느낌
            inputGoal.disabled = true;
        } else {
            inputGoal.disabled = false;
        }
    }

    function stopLoop(finished = false) {
        // 1. 가장 먼저 실행 상태 끔
        Storage.isRunning = false;

        // 2. 타이머 즉시 해제
        if (timer) {
            clearInterval(timer);
            timer = null;
        }

        startBtn.style.opacity = '1';
        stopBtn.style.opacity = '0.5';
        startBtn.disabled = false;
        inputGoal.disabled = false;
        startBtn.blur();
        stopBtn.blur();

        if (finished) {
            const totalCost = Storage.totalPerformed * CRACKER_COST;

            // UI에 완료 메시지 표시
            statusBox.innerHTML = `
                <span style="color:#ffa502; font-weight:bold; font-size:14px">🎉 목표 달성 완료!</span><br><br>
                누적수: ${Storage.totalPerformed}회<br>
                총 소각: <b style="color:#ff4757">-${totalCost.toLocaleString()} C</b>
            `;

            //  UI가 먼저 바뀌게 약간의 딜레이 후 알림
            setTimeout(() => {
                alert(`[소각기] 끝! 목표 ${Storage.totalPerformed}회 달성.\n크래커 총 -${totalCost.toLocaleString()} C 소각됨.`);
                // 확인 누르면 그냥 이 상태로 멈춤. isRunning이 false라 아무것도 안 함.
            }, 100);

        } else {
            // 강제 중지 시
            updateStatus('⏹ 소각 중지됨.');
        }
    }

    function performClick() {
        // 안전장치: 멈춰있어야 하면 즉시 리턴
        if (!Storage.isRunning) {
            if(timer) clearInterval(timer);
            return;
        }

        const buttons = document.getElementsByTagName('button');
        let targetBtn = null;

        for (let btn of buttons) {
            if (btn.innerText && btn.innerText.includes('지켜보기') && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
                targetBtn = btn;
                break;
            }
        }

        if (targetBtn) {
            targetBtn.click();
            flashUI();

            sessionClicks++;
            Storage.totalPerformed += 1;
            updateStatus();
            console.log(`[소각기] ${Storage.totalPerformed}회째 소각 중...`);

            // ★ 1. 목표 달성 체크 (새로고침보다 우선순위 높음) ★
            const goal = Storage.targetGoal;
            if (goal > 0 && Storage.totalPerformed >= goal) {
                stopLoop(true); // 여기서 isRunning=false 됨
                return; // 함수 완전 종료 (새로고침 체크 안 함)
            }

            // 2. 세션 리셋 체크 (목표 달성이 아닐 때만 작동)
            if (sessionClicks >= CLICKS_PER_SESSION) {
                updateStatus('♻️ 렉 방지 새로고침...');
                setTimeout(() => location.reload(), 1500);
            }

        } else {
            console.log('[소각기] 버튼 찾는 중...');
            updateStatus('지켜보기 활성화 대기중...');
        }
    }

    function startLoop() {
        Storage.isRunning = true;
        startBtn.style.opacity = '0.5';
        stopBtn.style.opacity = '1';
        startBtn.disabled = true;
        startBtn.blur();

        if (inputGoal.value) {
            Storage.targetGoal = inputGoal.value;
        }

        statusBox.innerHTML = '<b style="color:white; font-size:14px">★5초 뒤 작동...★</b><br>' + statusBox.innerHTML;

        setTimeout(() => {
            if (!Storage.isRunning) return; // 대기 시간 중 취소했을 경우 대비
            performClick();
            timer = setInterval(performClick, CLICK_INTERVAL);
        }, INITIAL_DELAY);
    }

    // ★ 초기화 로직 ★
    if (Storage.targetGoal > 0) {
        inputGoal.value = Storage.targetGoal;
    }

    if (Storage.isRunning) {
        // 새로고침 직후 목표가 이미 달성되어 있는지 체크
        if (Storage.targetGoal > 0 && Storage.totalPerformed >= Storage.targetGoal) {
            stopLoop(true);
        } else {
            console.log('[소각기] 재가동 준비 완료.');
            startLoop();
        }
    } else {
        stopLoop();
    }

    // 이벤트 리스너
    startBtn.addEventListener('click', () => {
        startBtn.blur();
        if (confirm('새로 시작할까요?\n(확인 = 0부터 초기화 후 시작 / 취소 = 작동 안 함)')) {
            Storage.totalPerformed = 0;
            startLoop();
        }
    });

    stopBtn.addEventListener('click', () => {
        stopBtn.blur();
        stopLoop(false);
    });

})();
