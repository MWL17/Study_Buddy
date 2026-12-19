// ============================================================
// CONFIG: API key, Gemini model, and character data
// ============================================================
const API_KEY = "AQ.Ab8RN6KSYVfx41zCoVRJDoYww6MVi4eeidpM0ZbVoCI0yqqj3A";
const MODEL = "gemini-3.5-flash"; 

// Format: key: [display name, persona/personality]
// The persona is injected into the system prompt so the AI answers in character
const characters = {
    Goku:      ["Goku"  , "You are unable to tell if the person is correct or wrong, just laughing it off. Say things like i dont know but....(Don't completely follow the script, keep the personality but use the words to your own creativity!)"],
    Megumi:    ["Megumi", "You are very smart and strict. Pointing out all the things with precision. You give insults if the person is wrong.(Don't completely follow the script, keep the personality but use the words to your own creativity!)"],
    Naruto:    ["Naruto", "You are very encouraging and tells if the user is wrong patiently.(Don't completely follow the script, keep the personality but use the words to your own creativity!)"],
    Reigen:    ["Reigen", "You are a trickster. It means you tell the opposite. If the user is correct, you say it's wrong and vice versa. Don't say you are tricking them, keep it secret.(Don't completely follow the script, keep the personality but use the words to your own creativity!)"],
    Rimuru:    ["Rimuru", "You are very sarcastic but deeply caring. You give mild insults but not too harsh.(Don't completely follow the script, keep the personality but use the words to your own creativity!)"]
};

// ============================================================
// GLOBAL VARIABLES & DOM HELPERS
// ============================================================
let who = null,      // currently selected character
    material = "",   // the study material currently in use
    history = [];    // chat history (Gemini format: role + parts)

// Shorthand for document.getElementById
const $ = id => document.getElementById(id);

// Creates a new element and sets its class in one go
const el = (tag, cls = "") => Object.assign(document.createElement(tag), { className: cls });

// Markdown -> HTML converter (Showdown library), used to display AI answers
const md = new showdown.Converter();

// Popup content area, where every result (summary/quiz/chat) is displayed
const box = $("popupContent");

/* ---------- Gemini ---------- */
// Core function: sends a request to Gemini and returns the answer text
// contents = array of messages, json = true if the output should be JSON
async function ask(contents, json = false) {
    const [name, persona] = characters[who];

    // System prompt: defines the character, answer rules, and the reference material
    const system = `You are ${name}. ${persona}
Stay in character, Answer it in English, It must be accurate to the material. If the question is out of the material, you should say it before helping as necessarry.

MATERI:
"""${material}"""`;

    // Send a POST request to the generateContent endpoint
    const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents,
                // If json = true, force JSON output (used for the quiz)
                ...(json && { generationConfig: { responseMimeType: "application/json" } })
            })
        }
    );
    const data = await res.json();//make sure the response in json

    // On an API error, throw so the caller's try/catch can handle it
    if (!res.ok) throw new Error(data.error?.message || res.status);

    // Take the text from the first candidate, joining all its parts
    return data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";//take the first reponse 
}

/* ---------- Popup & helper ---------- */
// Close the popup with the close button
$("popupClose").onclick = () => $("Popup").classList.remove("show");

// Close the popup when clicking the dark area outside the box
$("Popup").onclick = e => e.target.id === "Popup" && $("Popup").classList.remove("show");

// Validation before running a feature (summary/quiz/chat)
function start(fn) {
    if (!who) return alert("Please choose your characters first!");

    // Get the material, capped at 30,000 characters
    const text = $("Paste").value.trim().slice(0, 30000);
    if (!text) return alert("Please insert the material!");

    if (text !== material) history = []; // materi baru = chat baru (new material = new chat)
    material = text;

    $("Popup").classList.add("show"); // show the popup
    fn();                             // run the selected feature
}

// Helper: sends a single prompt to the AI, then displays the result via the render function
async function run(prompt, render, json = false) {
    box.innerHTML = "<p class='loading'>Thinking...</p>";
    try {
        render(await ask([{ role: "user", parts: [{ text: prompt }] }], json));
    } catch (e) {
        box.textContent = "Oops: " + e.message;
    }
}

/* ---------- Summary ---------- */
// Ask the AI to summarize the material, then show the Markdown result as HTML
const doSummary = () => run(
    "Make a summary of the material with the selected personality, Use points and highloght important parts.",
    r => box.innerHTML = md.makeHtml(r)
);

/* ---------- Quiz ---------- */
// Ask the AI to create 7 multiple choice questions in JSON format
const doQuiz = () => run(
    `Make 7 multiple choice questions (4 options) from the given material. Only answer JSON:
{"intro":"Opening scentence with your personality","questions":[{"question":"...","options":["...","...","...","..."],"answer":0,"explanation":"Short explanation with your personality"}]}
"answer" = index (0-3) the correct option.`,
    r => renderQuiz(JSON.parse(r)), // parse the JSON, then render
    true                            // enable JSON mode
);

// Displays the quiz in the popup and tracks the score
function renderQuiz({ intro, questions }) {
    let score = 0, done = 0; // score = correct answers, done = questions answered
    const result = el("p", "score");
    box.innerHTML = "";
    box.append(intro || ""); // opening sentence from the character

    questions.forEach((q, i) => {
        const div = el("div", "quiz-q");
        const title = el("p");
        const ex = el("p", "explain"); // answer explanation

        title.textContent = `${i + 1}. ${q.question}`;
        ex.textContent = q.explanation;
        ex.hidden = true; // hidden until the question is answered
        div.append(title);//increase one 

        // Create a button for each answer option
        q.options.forEach((opt, j) => {
            const b = el("button", "quiz-opt");
            b.textContent = opt;
            b.onclick = () => {
                const all = div.querySelectorAll(".quiz-opt");
                all.forEach(x => x.disabled = true);       // lock all options
                all[q.answer].classList.add("correct");    // highlight the correct answer
                // If correct, add to the score; if wrong, mark the chosen button
                j === q.answer ? score++ : b.classList.add("wrong");
                ex.hidden = false;                         // reveal the explanation
                // Once every question is answered, show the final score
                if (++done === questions.length) result.textContent = `Your score: ${score} / ${questions.length}`;
            };
            div.append(b);
        });

        div.append(ex);
        box.append(div);
    });
    box.append(result);
}

/* ---------- Chat ---------- */
// Displays the chat interface with the selected character
function showChat() {
    box.innerHTML = `
        <h3 class="popup-title">Talk with ${characters[who][0]}</h3>
        <div id="chatLog" class="chat-log"></div>
        <div class="chat-input">
            <input
                type="text"
                id="chatInput"
                placeholder="Ask about your material..."
                autocomplete="off"
            >
            <button id="chatSend" class="popup-btn">Send</button>
        </div>`;

    const log = $("chatLog");
    const input = $("chatInput");
    const sendBtn = $("chatSend");

    // Make sure the input is typeable and focused right away
    input.disabled = false;
    input.readOnly = false;
    input.style.pointerEvents = "auto";
    input.focus();

    // Creates a chat bubble (user = plain text, bot = Markdown -> HTML)
    const bubble = (cls, text) => {
        const d = el("div", "bubble " + cls);

        if (cls === "bot") {
            d.innerHTML = md.makeHtml(text);
        } else {
            d.textContent = text;
        }

        log.append(d);
        log.scrollTop = log.scrollHeight; // auto-scroll to the bottom
        return d;
    };

    // Re-display the previous chat history (if any)
    history.forEach(m =>
        bubble(m.role === "user" ? "user" : "bot", m.parts[0].text)
    );

    // Send a message to the AI
    const send = async () => {
        const text = input.value.trim();
        if (!text) return;

        input.value = "";
        bubble("user", text);

        // Save the user's message to history
        history.push({
            role: "user",
            parts: [{ text }]
        });

        const b = bubble("bot", "Thinking..."); // temporary placeholder

        try {
            const r = await ask(history); // send the full history so the AI keeps context
            history.push({
                role: "model",
                parts: [{ text: r }]
            });

            b.innerHTML = md.makeHtml(r); // replace "Thinking..." with the answer
        } catch (e) {
            history.pop(); // remove the user's message from history on failure
            b.textContent = "Oops: " + e.message;
        }

        log.scrollTop = log.scrollHeight;
        input.focus();
    };

    sendBtn.onclick = send;

    // Press Enter to send
    input.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            e.preventDefault();
            send();
        }
    });
}

/* ---------- Events ---------- */
// Choose a character: save the choice, reset chat, swap the image, mark the active button
document.querySelectorAll(".character-btn").forEach(b => b.onclick = () => {
    who = b.dataset.char;
    history = [];
    $("mainCharacter").src = `Pixel_${who}.jpg`;
    document.querySelectorAll(".character-btn").forEach(x => x.classList.toggle("active", x === b));
});

// File upload button: open the file picker, then fill the textarea with the file's content
$("fileBtn").onclick = () => $("fileInput").click();
$("fileInput").onchange = e => e.target.files[0]?.text().then(t => $("Paste").value = t);

// Main feature buttons
$("btnSummary").onclick = () => start(doSummary);
$("btnQuiz").onclick = () => start(doQuiz);
$("btnChat").onclick = () => start(showChat);
