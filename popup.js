const storageList = document.getElementById("storageList");
const searchInput = document.getElementById("searchInput");
const refreshBtn = document.getElementById("refreshBtn");
const clearAllBtn = document.getElementById("clearAllBtn");
const filterButtons = document.querySelectorAll(".filter-btn");

const websiteName = document.getElementById("websiteName");
const totalItems = document.getElementById("totalItems");
const totalSize = document.getElementById("totalSize");

let allStorageData = [];
let currentFilter = "all";
let currentTab = null;

// Load storage when extension opens
document.addEventListener("DOMContentLoaded", loadStorageData);

// Get current website storage
async function loadStorageData() {

    try {

        storageList.innerHTML = `
            <div class="empty-state">
                <div>⏳</div>

                <h3>Loading storage data...</h3>

                <p>
                    Reading localStorage,
                    sessionStorage and cookies.
                </p>
            </div>
        `;

        const tabs = await chrome.tabs.query({
            active: true,
            currentWindow: true
        });

        currentTab = tabs[0];

        if (
            !currentTab ||
            !currentTab.id ||
            !currentTab.url
        ) {
            showError(
                "Unable to access the current website."
            );

            return;
        }

        // Extension cannot access Chrome internal pages
        if (
            currentTab.url.startsWith("chrome://") ||
            currentTab.url.startsWith("edge://") ||
            currentTab.url.startsWith("about:")
        ) {

            websiteName.innerText =
                "Restricted Browser Page";

            showError(
                "Open a normal website and try again."
            );

            return;
        }

        const currentURL =
            new URL(currentTab.url);

        websiteName.innerText =
            currentURL.hostname;

        // Read localStorage and sessionStorage
        const results =
            await chrome.scripting.executeScript({

                target: {
                    tabId: currentTab.id
                },

                function: readWebsiteStorage

            });

        const websiteStorage =
            results[0]?.result || [];

        // Read cookies
        const cookies =
            await chrome.cookies.getAll({

                url: currentTab.url

            });

        const cookieData =
            cookies.map(cookie => ({

                key: cookie.name,

                value: cookie.value,

                type: "cookie",

                size:
                    calculateSize(
                        cookie.name,
                        cookie.value
                    )

            }));

        allStorageData = [

            ...websiteStorage,

            ...cookieData

        ];

        updateStatistics();

        displayStorageData();

    }

    catch (error) {

        console.error(error);

        showError(
            "Storage data could not be loaded."
        );

    }

}

// Runs inside current website
function readWebsiteStorage() {

    const data = [];

    // localStorage
    for (
        let i = 0;
        i < localStorage.length;
        i++
    ) {

        const key =
            localStorage.key(i);

        const value =
            localStorage.getItem(key);

        data.push({

            key: key,

            value: value,

            type: "localStorage",

            size:
                new Blob([
                    String(key) +
                    String(value)
                ]).size

        });

    }

    // sessionStorage
    for (
        let i = 0;
        i < sessionStorage.length;
        i++
    ) {

        const key =
            sessionStorage.key(i);

        const value =
            sessionStorage.getItem(key);

        data.push({

            key: key,

            value: value,

            type: "sessionStorage",

            size:
                new Blob([
                    String(key) +
                    String(value)
                ]).size

        });

    }

    return data;

}

// Calculate cookie size
function calculateSize(key, value) {

    return new Blob([

        String(key) +
        String(value)

    ]).size;

}

// Display data
function displayStorageData() {

    const searchText =
        searchInput.value
            .trim()
            .toLowerCase();

    const filteredData =
        allStorageData.filter(item => {

            const matchesSearch =

                item.key
                    .toLowerCase()
                    .includes(searchText)

                ||

                String(item.value)
                    .toLowerCase()
                    .includes(searchText);

            const matchesFilter =

                currentFilter === "all"

                ||

                item.type === currentFilter;

            return (
                matchesSearch &&
                matchesFilter
            );

        });

    storageList.innerHTML = "";

    if (filteredData.length === 0) {

        storageList.innerHTML = `

            <div class="empty-state">

                <div>🗄️</div>

                <h3>
                    No storage entries found
                </h3>

                <p>
                    No items match the selected
                    filter or search.
                </p>

            </div>

        `;

        return;

    }

    filteredData.forEach(item => {

        const storageItem =
            document.createElement("div");

        storageItem.className =
            "storage-item";

        storageItem.innerHTML = `

            <div class="item-header">

                <p class="item-key">

                    ${escapeHTML(item.key)}

                </p>

                <span class="storage-type">

                    ${getTypeName(item.type)}

                </span>

            </div>

            <div class="item-value">

                ${escapeHTML(
                    String(item.value)
                )}

            </div>

            <div class="item-footer">

                <span class="item-size">

                    ${formatBytes(item.size)}

                </span>

                <button class="delete-btn">

                    Delete

                </button>

            </div>

        `;

        const deleteButton =
            storageItem.querySelector(
                ".delete-btn"
            );

        deleteButton.addEventListener(
            "click",
            () => {

                deleteStorageItem(item);

            }
        );

        storageList.appendChild(
            storageItem
        );

    });

}

// Search
searchInput.addEventListener(
    "input",
    displayStorageData
);

// Filters
filterButtons.forEach(button => {

    button.addEventListener(
        "click",
        () => {

            filterButtons.forEach(btn => {

                btn.classList.remove(
                    "active"
                );

            });

            button.classList.add(
                "active"
            );

            currentFilter =
                button.dataset.filter;

            displayStorageData();

        }
    );

});

// Refresh
refreshBtn.addEventListener(
    "click",
    loadStorageData
);

// Delete one item
async function deleteStorageItem(item) {

    try {

        if (
            item.type === "localStorage" ||
            item.type === "sessionStorage"
        ) {

            await chrome.scripting
                .executeScript({

                    target: {

                        tabId:
                            currentTab.id

                    },

                    function:
                        removeWebsiteStorage,

                    args: [

                        item.type,

                        item.key

                    ]

                });

        }

        else if (
            item.type === "cookie"
        ) {

            const currentURL =
                new URL(
                    currentTab.url
                );

            const cookieURL =

                currentURL.protocol

                + "//"

                + currentURL.host

                + "/";

            await chrome.cookies.remove({

                url: cookieURL,

                name: item.key

            });

        }

        await loadStorageData();

    }

    catch (error) {

        console.error(error);

        alert(
            "Unable to delete this item."
        );

    }

}

// Runs inside current website
function removeWebsiteStorage(
    type,
    key
) {

    if (
        type === "localStorage"
    ) {

        localStorage.removeItem(key);

    }

    else if (
        type === "sessionStorage"
    ) {

        sessionStorage.removeItem(key);

    }

}

// Clear all
clearAllBtn.addEventListener(
    "click",
    async () => {

        if (
            allStorageData.length === 0
        ) {

            alert(
                "No storage data to clear."
            );

            return;

        }

        const confirmation =
            confirm(

                "Delete all localStorage, " +

                "sessionStorage and cookies " +

                "for this website?"

            );

        if (!confirmation) {

            return;

        }

        try {

            await chrome.scripting
                .executeScript({

                    target: {

                        tabId:
                            currentTab.id

                    },

                    function:
                        clearWebsiteStorage

                });

            const cookies =
                await chrome.cookies.getAll({

                    url:
                        currentTab.url

                });

            const currentURL =
                new URL(
                    currentTab.url
                );

            for (
                const cookie
                of cookies
            ) {

                const cookieURL =

                    currentURL.protocol

                    + "//"

                    + currentURL.host

                    + cookie.path;

                await chrome.cookies
                    .remove({

                        url: cookieURL,

                        name:
                            cookie.name

                    });

            }

            await loadStorageData();

        }

        catch (error) {

            console.error(error);

            alert(
                "Unable to clear storage."
            );

        }

    }
);

// Runs inside current website
function clearWebsiteStorage() {

    localStorage.clear();

    sessionStorage.clear();

}

// Statistics
function updateStatistics() {

    totalItems.innerText =
        allStorageData.length;

    const size =
        allStorageData.reduce(

            (total, item) =>

                total + item.size,

            0

        );

    totalSize.innerText =
        formatBytes(size);

}

// Format bytes
function formatBytes(bytes) {

    if (bytes === 0) {

        return "0 B";

    }

    if (bytes < 1024) {

        return bytes + " B";

    }

    return (

        bytes / 1024

    ).toFixed(2) + " KB";

}

// Storage type names
function getTypeName(type) {

    if (
        type === "localStorage"
    ) {

        return "LOCAL";

    }

    if (
        type === "sessionStorage"
    ) {

        return "SESSION";

    }

    return "COOKIE";

}

// Prevent HTML injection
function escapeHTML(value) {

    const element =
        document.createElement("div");

    element.textContent =
        value;

    return element.innerHTML;

}

// Error UI
function showError(message) {

    totalItems.innerText = "0";

    totalSize.innerText = "0 B";

    storageList.innerHTML = `

        <div class="empty-state">

            <div>⚠️</div>

            <h3>
                Unable to read storage
            </h3>

            <p>

                ${message}

            </p>

        </div>

    `;

}