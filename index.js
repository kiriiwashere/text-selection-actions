import {
    eventSource,
    event_types,
    saveChatDebounced,
    messageFormatting,
    addCopyToCodeBlocks,
} from "../../../../script.js";
import {
    getContext,
} from "../../../extensions.js";

const extensionName = "text-selection-actions";
let tsMenu = null;

//Strips HTML tags from a string

function stripHtml(html) {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
}

// Creates a mapping between raw markdown text and rendered HTML text
 
function createTextMapping(rawText, formattedHtml) {
    const formattedText = stripHtml(formattedHtml);
    const mapping = [];
    let rawIndex = 0;
    let formattedIndex = 0;

    while (rawIndex < rawText.length && formattedIndex < formattedText.length) {
        if (rawText[rawIndex] === formattedText[formattedIndex]) {
            mapping.push([rawIndex, formattedIndex]);
            rawIndex++;
            formattedIndex++;
        } else if (rawText.substr(rawIndex, 3) === '...' && formattedText[formattedIndex] === '…') {
            mapping.push([rawIndex, formattedIndex]);
            mapping.push([rawIndex + 1, formattedIndex]);
            mapping.push([rawIndex + 2, formattedIndex]);
            rawIndex += 3;
            formattedIndex++;
        } else if (formattedText[formattedIndex] === ' ' || formattedText[formattedIndex] === '\n') {
            formattedIndex++;
        } else {
            rawIndex++;
        }
    }

    return {
        formattedToRaw: (formattedOffset) => {
            let low = 0;
            let high = mapping.length - 1;
            while (low <= high) {
                let mid = Math.floor((low + high) / 2);
                if (mapping[mid][1] === formattedOffset) return mapping[mid][0];
                else if (mapping[mid][1] < formattedOffset) low = mid + 1;
                else high = mid - 1;
            }
            if (low > 0) low--;
            return mapping[low][0] + (formattedOffset - mapping[low][1]);
        }
    };
}

// Gets the text offset of a node within its parent

function getTextOffset(parent, node) {
    const treeWalker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT, null, false);
    let offset = 0;
    while (treeWalker.nextNode() !== node) {
        offset += treeWalker.currentNode.length;
    }
    return offset;
}

// Logic to handle menu item clicks

async function handleActionClick(e) {
    const action = e.target.dataset.action;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0).cloneRange();
    const mesTextDiv = $(selection.anchorNode).closest('.mes_text')[0];
    if (!mesTextDiv) return;

    const messageDiv = $(mesTextDiv).closest('.mes');
    const mesId = messageDiv.attr('mesid');
    const swipeId = messageDiv.attr('swipeid');

    const fullMessage = getContext().chat[mesId].mes;
    const formattedMessage = messageFormatting(fullMessage, undefined, getContext().chat[mesId].isSystem, getContext().chat[mesId].isUser, mesId);
    const mapping = createTextMapping(fullMessage, formattedMessage);

    const startOffset = getTextOffset(mesTextDiv, range.startContainer) + range.startOffset;
    const endOffset = getTextOffset(mesTextDiv, range.endContainer) + range.endOffset;

    const rawStart = mapping.formattedToRaw(startOffset);
    const rawEnd = mapping.formattedToRaw(endOffset);

    const selectedRawText = fullMessage.substring(rawStart, rawEnd);
    let newText = selectedRawText;

    if (action === 'delete') newText = '';
    else if (action === 'uppercase') newText = selectedRawText.toUpperCase();
    else if (action === 'lowercase') newText = selectedRawText.toLowerCase();

    const newMessage = fullMessage.slice(0, rawStart) + newText + fullMessage.slice(rawEnd);

    // Update Context
    getContext().chat[mesId].mes = newMessage;
    if (swipeId !== undefined && getContext().chat[mesId].swipes) {
        getContext().chat[mesId].swipes[swipeId] = newMessage;
    }

    // Update UI
    mesTextDiv.innerHTML = messageFormatting(newMessage, getContext().name2, getContext().chat[mesId].isSystem, getContext().chat[mesId].isUser, mesId);
    addCopyToCodeBlocks(mesTextDiv);

    // Save
    await getContext().saveChat();
    
    removeMenu();
    window.getSelection().removeAllRanges();
}

function removeMenu() {
    if (tsMenu) {
        tsMenu.remove();
        tsMenu = null;
    }
}

function positionMenu() {
    if (!tsMenu) return;
    const selection = window.getSelection();
    if (selection.rangeCount === 0) return;
    
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    let left = rect.left;
    let top = rect.bottom + 5;

    if (left + tsMenu.offsetWidth > window.innerWidth) left = window.innerWidth - tsMenu.offsetWidth - 10;
    if (top + tsMenu.offsetHeight > window.innerHeight) top = rect.top - tsMenu.offsetHeight - 5;

    tsMenu.style.left = `${left}px`;
    tsMenu.style.top = `${top}px`;
}

function createMenu() {
    removeMenu();
    tsMenu = document.createElement('div');
    tsMenu.className = 'ts-ctx-menu';
    tsMenu.style.position = 'fixed';

    const actions = [
        { label: 'Delete', action: 'delete' },
        { label: 'UPPERCASE', action: 'uppercase' },
        { label: 'lowercase', action: 'lowercase' }
    ];

    actions.forEach(item => {
        const div = document.createElement('div');
        div.className = 'ts-ctx-item';
        div.textContent = item.label;
        div.dataset.action = item.action;
        div.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleActionClick(e);
        });
        tsMenu.appendChild(div);
    });

    document.body.appendChild(tsMenu);
    positionMenu();
}

function handleSelectionChange() {
    const selection = window.getSelection();
    const text = selection.toString().trim();

    if (text.length > 0) {
        const range = selection.getRangeAt(0);
        const startMesText = $(range.startContainer).closest('.mes_text');
        const endMesText = $(range.endContainer).closest('.mes_text');

        if (startMesText.length && startMesText[0] === endMesText[0]) {
            createMenu();
            return;
        }
    }
    removeMenu();
}

jQuery(() => {
    document.addEventListener('selectionchange', () => {
        setTimeout(handleSelectionChange, 50);
    });

    // Handle clicks outside to close
    document.addEventListener('mousedown', (e) => {
        if (tsMenu && !tsMenu.contains(e.target)) {
            removeMenu();
        }
    });

    console.log("Text Selection Actions (Lite) initialized");
});
