
// ==========================================
// TASKNEST - SUPABASE CONNECTION
// ==========================================

const SUPABASE_URL = "https://iyzmysofhqheavjseeio.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_3Yum7ofeLIncUs2sTtxo3A_VHWh1mmr";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);


// ==========================================
// HTML ELEMENTS
// ==========================================

const input = document.getElementById("todo-input");
const submit = document.querySelector(".add-btn");
const todoListDiv = document.querySelector(".todo-list");
const clearAllBtn = document.querySelector(".clear-btn");
const controls = document.querySelector(".controls");

const allTodos = document.getElementById("all");
const pendingTodos = document.getElementById("pending");
const completedTodos = document.getElementById("completed");

const counter = document.getElementById("counter");
const alertBox = document.querySelector(".alert");

const authSection = document.getElementById("auth-section");
const todoApp = document.getElementById("todo-app");

const signupEmail = document.getElementById("signup-email");
const signupPassword = document.getElementById("signup-password");

const signinEmail = document.getElementById("signin-email");
const signinPassword = document.getElementById("signin-password");

const signupBtn = document.getElementById("signup-btn");
const signinBtn = document.getElementById("signin-btn");
const signoutBtn = document.getElementById("signout-btn");

const authMessage = document.getElementById("auth-message");
const userEmail = document.getElementById("user-email");


// ==========================================
// VARIABLES
// ==========================================

let todosArray = [];
let currentUser = null;
let editingTodoId = null;
let currentFilter = "all";


// ==========================================
// AUTHENTICATION MESSAGES
// ==========================================

function showAuthMessage(message) {
    authMessage.textContent = message;
}

function displayAlert(message, action) {
    alertBox.textContent = message;
    alertBox.className = `alert alert-${action}`;

    setTimeout(() => {
        alertBox.textContent = "";
        alertBox.className = "alert";
    }, 3000);
}


// ==========================================
// SHOW APPLICATION
// ==========================================

async function openTodoApp(user) {

    currentUser = user;

    authSection.hidden = true;
    todoApp.hidden = false;
    signoutBtn.hidden = false;

    userEmail.textContent = user.email || "";

    currentFilter = "all";
    setActiveFilter();

    await loadTodos();
}


// ==========================================
// SHOW LOGIN SCREEN
// ==========================================

function showLoginScreen() {

    currentUser = null;
    todosArray = [];

    editingTodoId = null;
    currentFilter = "all";

    authSection.hidden = false;
    todoApp.hidden = true;
    signoutBtn.hidden = true;

    signupPassword.value = "";
    signinPassword.value = "";

    userEmail.textContent = "";

    renderTodos();
}


// ==========================================
// SIGN UP
// ==========================================

signupBtn.addEventListener("click", async () => {

    const email = signupEmail.value.trim();
    const password = signupPassword.value;

    if (!email || !password) {
        showAuthMessage("Please enter your email and password.");
        return;
    }

    if (password.length < 6) {
        showAuthMessage("Password must be at least 6 characters.");
        return;
    }

    signupBtn.disabled = true;
    showAuthMessage("Creating your account...");

    try {

        const { data, error } = await db.auth.signUp({

            email: email,
            password: password,

            options: {
                emailRedirectTo: window.location.origin + window.location.pathname
            }

        });

        if (error) {
            showAuthMessage(error.message);
            return;
        }

        if (data.session) {

            showAuthMessage("");
            await openTodoApp(data.user);

        } else {

            showAuthMessage(
                "Account created! Check your email to confirm your account, then Sign In."
            );

        }

    } catch (error) {

        showAuthMessage(error.message);

    } finally {

        signupBtn.disabled = false;

    }

});


// ==========================================
// SIGN IN
// ==========================================

signinBtn.addEventListener("click", async () => {

    const email = signinEmail.value.trim();
    const password = signinPassword.value;

    if (!email || !password) {
        showAuthMessage("Please enter your email and password.");
        return;
    }

    signinBtn.disabled = true;
    showAuthMessage("Signing in...");

    try {

        const { data, error } = await db.auth.signInWithPassword({

            email: email,
            password: password

        });

        if (error) {
            showAuthMessage(error.message);
            return;
        }

        showAuthMessage("");

        await openTodoApp(data.user);

    } catch (error) {

        showAuthMessage(error.message);

    } finally {

        signinBtn.disabled = false;

    }

});


// ==========================================
// SIGN OUT
// ==========================================

signoutBtn.addEventListener("click", async () => {

    signoutBtn.disabled = true;

    try {

        const { error } = await db.auth.signOut();

        if (error) {
            displayAlert(error.message, "danger");
            return;
        }

        showLoginScreen();
        showAuthMessage("You signed out successfully.");

    } catch (error) {

        displayAlert(error.message, "danger");

    } finally {

        signoutBtn.disabled = false;

    }

});


// ==========================================
// LOAD TODOS FROM SUPABASE
// ==========================================

async function loadTodos() {

    const { data, error } = await db
        .from("todos")
        .select("*")
        .order("created_at", { ascending: true });

    if (error) {
        displayAlert(error.message, "danger");
        return;
    }

    todosArray = data || [];

    renderTodos();

}


// ==========================================
// DISPLAY TODOS
// ==========================================

function renderTodos() {

    todoListDiv.innerHTML = "";

    const filteredTodos = todosArray.filter(todo => {

        if (currentFilter === "pending") {
            return !todo.completed;
        }

        if (currentFilter === "completed") {
            return todo.completed;
        }

        return true;

    });

    filteredTodos.forEach(todo => {

        const todoItem = document.createElement("div");

        todoItem.className = todo.completed
            ? "todo-item-done"
            : "todo-item";

        todoItem.dataset.id = todo.id;


        const todoText = document.createElement("div");
        todoText.className = "todo-text";


        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.className = "todo-checkbox";
        checkbox.id = `todo-checkbox-${todo.id}`;
        checkbox.checked = todo.completed;


        const label = document.createElement("label");

        label.className = "todo-title";
        label.htmlFor = checkbox.id;
        label.textContent = todo.title;


        todoText.appendChild(checkbox);
        todoText.appendChild(label);


        const buttons = document.createElement("div");
        buttons.className = "btn-container";


        const editBtn = document.createElement("button");

        editBtn.type = "button";
        editBtn.className = "edit-btn";
        editBtn.setAttribute("aria-label", "Edit task");


        const deleteBtn = document.createElement("button");

        deleteBtn.type = "button";
        deleteBtn.className = "delete-btn";
        deleteBtn.setAttribute("aria-label", "Delete task");


        buttons.appendChild(editBtn);
        buttons.appendChild(deleteBtn);


        todoItem.appendChild(todoText);
        todoItem.appendChild(buttons);

        todoListDiv.appendChild(todoItem);

    });

    updateCounter();

}


// ==========================================
// ADD OR UPDATE TODO
// ==========================================

submit.addEventListener("click", async () => {

    const title = input.value.trim();

    if (!title) {
        displayAlert("Please enter a task.", "danger");
        return;
    }

    if (isHTML(title)) {
        displayAlert("HTML tags are not allowed!", "danger");
        return;
    }

    submit.disabled = true;

    try {

        // UPDATE TODO

        if (editingTodoId) {

            const { error } = await db
                .from("todos")
                .update({
                    title: title
                })
                .eq("id", editingTodoId);

            if (error) {
                displayAlert(error.message, "danger");
                return;
            }

            todosArray = todosArray.map(todo => {

                if (todo.id === editingTodoId) {
                    return {
                        ...todo,
                        title: title
                    };
                }

                return todo;

            });

            editingTodoId = null;
            submit.value = "Add";

            displayAlert("Task updated successfully!", "success");

        }

        // ADD TODO

        else {

            const { data, error } = await db
                .from("todos")
                .insert({
                    title: title,
                    completed: false
                })
                .select()
                .single();

            if (error) {
                displayAlert(error.message, "danger");
                return;
            }

            todosArray.push(data);

            currentFilter = "all";
            setActiveFilter();

            displayAlert("Task added successfully!", "success");

        }

        input.value = "";

        renderTodos();

    } catch (error) {

        displayAlert(error.message, "danger");

    } finally {

        submit.disabled = false;

    }

});


// ==========================================
// EDIT AND DELETE TODOS
// ==========================================

todoListDiv.addEventListener("click", async (event) => {

    const button = event.target.closest("button");

    if (!button) return;

    const todoItem = button.closest(".todo-item, .todo-item-done");

    if (!todoItem) return;

    const id = todoItem.dataset.id;


    // DELETE TODO

    if (button.classList.contains("delete-btn")) {

        const { error } = await db
            .from("todos")
            .delete()
            .eq("id", id);

        if (error) {
            displayAlert(error.message, "danger");
            return;
        }

        todosArray = todosArray.filter(todo => todo.id !== id);

        renderTodos();

        displayAlert("Task deleted successfully!", "success");

    }


    // EDIT TODO

    else if (button.classList.contains("edit-btn")) {

        const todo = todosArray.find(todo => todo.id === id);

        if (!todo) return;

        input.value = todo.title;

        editingTodoId = id;

        submit.value = "Update";

        input.focus();

    }

});


// ==========================================
// COMPLETE OR UNCOMPLETE TODO
// ==========================================

todoListDiv.addEventListener("change", async (event) => {

    if (!event.target.classList.contains("todo-checkbox")) {
        return;
    }

    const todoItem = event.target.closest(".todo-item, .todo-item-done");

    if (!todoItem) return;

    const id = todoItem.dataset.id;
    const completed = event.target.checked;

    const { error } = await db
        .from("todos")
        .update({
            completed: completed
        })
        .eq("id", id);

    if (error) {

        displayAlert(error.message, "danger");

        renderTodos();

        return;

    }

    todosArray = todosArray.map(todo => {

        if (todo.id === id) {

            return {
                ...todo,
                completed: completed
            };

        }

        return todo;

    });

    renderTodos();

});


// ==========================================
// FILTER TODOS
// ==========================================

function setActiveFilter() {

    allTodos.classList.toggle("active", currentFilter === "all");

    pendingTodos.classList.toggle("active", currentFilter === "pending");

    completedTodos.classList.toggle("active", currentFilter === "completed");

}


controls.addEventListener("click", event => {

    const filter = event.target.closest("span[id]");

    if (!filter) return;

    currentFilter = filter.id;

    setActiveFilter();

    renderTodos();

});


// ==========================================
// CLEAR ALL TODOS
// ==========================================

clearAllBtn.addEventListener("click", clearAllTodos);

async function clearAllTodos() {

    if (!currentUser || todosArray.length === 0) {
        return;
    }

    const confirmed = confirm("Are you sure you want to clear all tasks?");

    if (!confirmed) return;

    const { error } = await db
        .from("todos")
        .delete()
        .eq("user_id", currentUser.id);

    if (error) {

        displayAlert(error.message, "danger");

        return;

    }

    todosArray = [];

    editingTodoId = null;
    submit.value = "Add";

    renderTodos();

    displayAlert("All tasks cleared!", "success");

}


// ==========================================
// UPDATE COUNTER
// ==========================================

function updateCounter() {

    const countCompleted = todosArray.filter(
        todo => todo.completed
    ).length;

    const countPending = todosArray.length - countCompleted;

    counter.innerHTML = `
        <span class="counter-left">${countPending}</span>
        &nbsp; pending &nbsp; &amp; &nbsp;
        <span class="counter-completed">${countCompleted}</span>
        &nbsp; completed
    `;

}


// ==========================================
// CHECK HTML INPUT
// ==========================================

function isHTML(text) {

    const element = document.createElement("div");

    element.innerHTML = text;

    return Array.from(element.childNodes).some(
        node => node.nodeType === 1
    );

}


// ==========================================
// PRESS ENTER TO ADD TODO
// ==========================================

input.addEventListener("keydown", event => {

    if (event.key === "Enter") {

        event.preventDefault();

        submit.click();

    }

});


// ==========================================
// INITIALIZE APPLICATION
// ==========================================

async function initializeApp() {

    authSection.hidden = false;
    todoApp.hidden = true;
    signoutBtn.hidden = true;

    try {

        const { data, error } = await db.auth.getSession();

        if (error) {

            showAuthMessage(error.message);

            return;

        }

        if (data.session) {

            await openTodoApp(data.session.user);

        } else {

            showLoginScreen();

        }

    } catch (error) {

        showAuthMessage(error.message);

    }

}


// ==========================================
// START TASKNEST
// ==========================================

initializeApp();
