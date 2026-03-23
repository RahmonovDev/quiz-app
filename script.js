const jsonFileInput = document.getElementById("jsonFileInput");
const fileStatus = document.getElementById("fileStatus");
const errorMessage = document.getElementById("errorMessage");
const startBtn = document.getElementById("startBtn");

const startScreen = document.getElementById("startScreen");
const quizScreen = document.getElementById("quizScreen");
const resultScreen = document.getElementById("resultScreen");

const progressText = document.getElementById("progressText");
const progressBar = document.getElementById("progressBar");
const timerDisplay = document.getElementById("timer");
const questionText = document.getElementById("questionText");
const questionHint = document.getElementById("questionHint");
const optionsContainer = document.getElementById("optionsContainer");
const nextBtn = document.getElementById("nextBtn");
const stopBtn = document.getElementById("stopBtn");
const restartBtn = document.getElementById("restartBtn");

const correctCountEl = document.getElementById("correctCount");
const wrongCountEl = document.getElementById("wrongCount");
const answeredCountEl = document.getElementById("answeredCount");

const QUESTION_TIME_SECONDS = 30;

let quizData = [];
let currentQuestionIndex = 0;
let timeLeft = QUESTION_TIME_SECONDS;
let timerId = null;
let questionResults = [];
let currentQuestionLocked = false;

jsonFileInput.addEventListener("change", handleFileUpload);
startBtn.addEventListener("click", startQuiz);
nextBtn.addEventListener("click", handleNextQuestion);
stopBtn.addEventListener("click", stopQuizNow);
restartBtn.addEventListener("click", resetToStartScreen);

function handleFileUpload(event) {
  const file = event.target.files[0];

  clearError();
  startBtn.disabled = true;
  quizData = [];

  if (!file) {
    fileStatus.textContent = "Fayl tanlanmagan";
    return;
  }

  fileStatus.textContent = `O'qilmoqda: ${file.name}`;
  fileStatus.classList.remove("is-success");

  const reader = new FileReader();

  reader.onload = function (loadEvent) {
    try {
      const parsedData = JSON.parse(loadEvent.target.result);
      quizData = normalizeQuizData(parsedData);
      fileStatus.textContent = `${file.name} faylidan ${quizData.length} ta savol yuklandi`;
      fileStatus.classList.add("is-success");
      startBtn.disabled = false;
    } catch (error) {
      showError(error.message);
      fileStatus.textContent = "Quiz faylini yuklab bo'lmadi";
      fileStatus.classList.remove("is-success");
      startBtn.disabled = true;
    }
  };

  reader.onerror = function () {
    showError("Faylni o'qib bo'lmadi. Iltimos, boshqa JSON faylni urinib ko'ring.");
    fileStatus.textContent = "Faylni o'qishda xatolik";
    fileStatus.classList.remove("is-success");
    startBtn.disabled = true;
  };

  reader.readAsText(file);
}

function normalizeQuizData(data) {
  let rawQuestions = [];

  // Supports both formats:
  // 1) [{ question, options, answer }]
  // 2) { title, description, questions: [{ question, options, correctAnswer }] }
  if (Array.isArray(data)) {
    rawQuestions = data;
  } else if (data && typeof data === "object" && Array.isArray(data.questions)) {
    rawQuestions = data.questions;
  } else {
    throw new Error(
      "Noto'g'ri JSON: savollar array ko'rinishida yoki 'questions' arrayga ega object bo'lishi kerak."
    );
  }

  if (rawQuestions.length === 0) {
    throw new Error("Noto'g'ri JSON: questions array bo'sh bo'lmasligi kerak.");
  }

  const normalized = rawQuestions.map((item, index) => {
    const questionNumber = index + 1;

    if (typeof item !== "object" || item === null) {
      throw new Error(`Savol ${index} indeksida noto'g'ri: object bo'lishi kerak.`);
    }

    if (typeof item.question !== "string" || item.question.trim() === "") {
      throw new Error(`${questionNumber}-savol: 'question' bo'sh bo'lmagan matn bo'lishi kerak.`);
    }

    if (!Array.isArray(item.options) || item.options.length < 2) {
      throw new Error(`${questionNumber}-savol: 'options' kamida 2 ta elementli array bo'lishi kerak.`);
    }

    const hasBadOption = item.options.some((option) => typeof option !== "string" || option.trim() === "");
    if (hasBadOption) {
      throw new Error(`${questionNumber}-savol: barcha variantlar bo'sh bo'lmagan matn bo'lishi kerak.`);
    }

    const resolvedAnswer =
      typeof item.correctAnswer === "string" && item.correctAnswer.trim() !== ""
        ? item.correctAnswer
        : item.answer;

    if (typeof resolvedAnswer !== "string" || resolvedAnswer.trim() === "") {
      throw new Error(
        `${questionNumber}-savol: 'correctAnswer' (yoki 'answer') bo'sh bo'lmagan matn bo'lishi kerak.`
      );
    }

    if (!item.options.includes(resolvedAnswer)) {
      throw new Error(
        `${questionNumber}-savol: to'g'ri javob variantlardan biriga aynan mos bo'lishi kerak.`
      );
    }

    return {
      question: item.question,
      options: item.options,
      answer: resolvedAnswer,
    };
  });

  return normalized;
}

function startQuiz() {
  if (quizData.length === 0) {
    showError("Iltimos, avval to'g'ri JSON fayl yuklang.");
    return;
  }

  clearError();

  // Shuffle once at quiz start so each question appears only once in random order.
  quizData = shuffleArray([...quizData]);
  currentQuestionIndex = 0;
  questionResults = new Array(quizData.length).fill(null);

  showScreen("quiz");
  renderCurrentQuestion();
}

function renderCurrentQuestion() {
  stopTimer();

  const question = quizData[currentQuestionIndex];
  currentQuestionLocked = false;
  nextBtn.classList.add("hidden");
  questionHint.textContent = "Davom etish uchun bitta javobni tanlang.";

  progressText.textContent = `${currentQuestionIndex + 1}/${quizData.length}`;
  updateProgressBar();
  questionText.textContent = question.question;

  optionsContainer.innerHTML = "";
  const shuffledOptions = shuffleArray(question.options);

  shuffledOptions.forEach((optionText) => {
    const optionButton = document.createElement("button");
    optionButton.type = "button";
    optionButton.className = "option-btn";
    optionButton.textContent = optionText;

    optionButton.addEventListener("click", () => handleOptionSelect(optionButton, optionText, question.answer));

    optionsContainer.appendChild(optionButton);
  });

  resetQuestionTimer();
}

function handleOptionSelect(selectedButton, selectedText, correctAnswer) {
  // Prevent selecting multiple answers for the same question.
  if (currentQuestionLocked) {
    return;
  }

  currentQuestionLocked = true;

  const allOptionButtons = optionsContainer.querySelectorAll(".option-btn");

  allOptionButtons.forEach((button) => {
    button.disabled = true;

    if (button.textContent === correctAnswer) {
      button.classList.add("correct");
    }
  });

  if (selectedText === correctAnswer) {
    questionResults[currentQuestionIndex] = "correct";
    questionHint.textContent = "To'g'ri javob. Keyingi tugmasini bosing.";
  } else {
    questionResults[currentQuestionIndex] = "wrong";
    selectedButton.classList.add("wrong");
    questionHint.textContent = "Xato javob. To'g'ri javob yashil rangda ko'rsatildi. Keyingi tugmasini bosing.";
  }

  stopTimer();
  nextBtn.classList.remove("hidden");
}

function handleNextQuestion() {
  finalizeCurrentQuestion();
  goToNextQuestionOrFinish();
}

function stopQuizNow() {
  finalizeCurrentQuestion();
  endQuiz();
}

function finalizeCurrentQuestion() {
  // If user did not answer in time, count it as missed/wrong.
  if (questionResults[currentQuestionIndex] === null) {
    questionResults[currentQuestionIndex] = "wrong";
  }
}

function goToNextQuestionOrFinish() {
  if (currentQuestionIndex >= quizData.length - 1) {
    endQuiz();
    return;
  }

  currentQuestionIndex += 1;
  renderCurrentQuestion();
}

function resetQuestionTimer() {
  timeLeft = QUESTION_TIME_SECONDS;
  updateTimerUI();

  timerId = setInterval(() => {
    timeLeft -= 1;
    updateTimerUI();

    if (timeLeft <= 0) {
      stopTimer();
      finalizeCurrentQuestion();
      goToNextQuestionOrFinish();
    }
  }, 1000);
}

function updateTimerUI() {
  timerDisplay.textContent = `${timeLeft}s`;

  if (timeLeft <= 10) {
    timerDisplay.classList.add("warning");
  } else {
    timerDisplay.classList.remove("warning");
  }
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function endQuiz() {
  stopTimer();

  const correct = questionResults.filter((item) => item === "correct").length;
  const wrong = questionResults.filter((item) => item === "wrong").length;
  const answered = correct + wrong;

  correctCountEl.textContent = String(correct);
  wrongCountEl.textContent = String(wrong);
  answeredCountEl.textContent = `${answered} / ${quizData.length}`;

  showScreen("result");
}

function resetToStartScreen() {
  stopTimer();

  currentQuestionIndex = 0;
  questionResults = [];
  currentQuestionLocked = false;
  progressBar.style.width = "0%";

  showScreen("start");
}

function showScreen(screenName) {
  const isStart = screenName === "start";
  const isQuiz = screenName === "quiz";
  const isResult = screenName === "result";

  startScreen.classList.toggle("active", isStart);
  quizScreen.classList.toggle("active", isQuiz);
  resultScreen.classList.toggle("active", isResult);

  startScreen.setAttribute("aria-hidden", String(!isStart));
  quizScreen.setAttribute("aria-hidden", String(!isQuiz));
  resultScreen.setAttribute("aria-hidden", String(!isResult));
}

function showError(message) {
  errorMessage.textContent = message;
}

function clearError() {
  errorMessage.textContent = "";
}

function updateProgressBar() {
  const percent = ((currentQuestionIndex + 1) / quizData.length) * 100;
  progressBar.style.width = `${percent}%`;
}

function shuffleArray(items) {
  const arr = [...items];

  // Fisher-Yates shuffle for unbiased random question order.
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  return arr;
}
