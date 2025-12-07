import { LightningElement } from 'lwc';
import getAllObjects from '@salesforce/apex/DataExportObjectController.getAllObjects';
import getFieldsForObject from '@salesforce/apex/DataExportObjectController.getFieldsForObject';
import getObjectData from '@salesforce/apex/DataExportObjectController.getObjectData';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import LightningConfirm from 'lightning/confirm';
import getChildRelationshipsForObject from '@salesforce/apex/DataExportObjectController.getChildRelationshipsForObject';

export default class QueryPanel extends LightningElement {

    inputquery = '';
    autocompleteMessage = '"from" Keyword not found';
    filteredResults = [];
    tableData = [];
    columnLabels = [];
    recordCount;
    queryError = '';
    cursorPos = 0;
    
    allObjects = [];
    allFields = [];

    path = [];
    selectedObject = '';
    selectedFields = [];
    lookupPrefix = '';
    queryHistory = [];
    currentObject = '';
    childRelationsCache = {};
    
    getCurrentObject() {
        return this.path.length === 0 ? this.selectedObject : this.path[this.path.length - 1];
    }
        
    handleQueryChange(event) {
        this.inputquery = event.target.value;
        if (this.inputquery.trim() === '') {
            this.resetSuggestions();
            return;
        }
        if (event.data === ',' || this.inputquery.endsWith(',')) {
            this.handleCommaInput();
            return;
        }
        if (event.data === '(') {
            this.startNestedQuery();
            return;
        }
        if (event.data === ')') {
            this.endNestedQuery();
            return;
        }

        const fromMatch = this.inputquery.match(/from\s+([a-zA-Z0-9_]*)(\s*)/i);
        if (fromMatch) {
            const typedObject = fromMatch[1] || '';
            const hasTrailingSpace = fromMatch[2].length > 0;
            const exactMatch = this.allObjects.find(
                obj => obj.value.toLowerCase() === typedObject.toLowerCase()
            );

            const matches = this.allObjects.filter(obj =>
                obj.value.toLowerCase().startsWith(typedObject.toLowerCase())
            );

            if (typedObject === '') {
                if (!this.allObjects.length) {
                    this.autocompleteMessage = 'Loading Objects...';
                    getAllObjects()
                        .then(result => {
                            this.allObjects = result;
                            this.filteredResults = this.allObjects.map(o => ({
                                type: 'object',
                                label: o.value,
                                value: o.value,
                                isChild: o.isChild || false,
                                objectApiName: o.value
                            }));
                            this.autocompleteMessage = 'Objects suggestions:';
                        })
                        .catch(err => console.error(err));
                    return;
                }
                this.filteredResults = this.allObjects.map(o => ({
                    type: 'object',
                    label: o.value,
                    value: o.value,
                    isChild: o.isChild || false,
                    objectApiName: o.value
                }));
                this.autocompleteMessage = 'Objects suggestions:';
                return;
            }


            if (hasTrailingSpace) {
                if (this.path.length > 1) {
                    const child = this.getCurrentObject();
                    getFieldsForObject({ objectApiName: child })
                        .then(result => {
                            this.allFields = result;
                            this.filteredResults = result.map(f => ({
                                type: 'field',
                                label: f.value,
                                value: f.value,
                                lookup: f.lookupTo || null
                            }));
                            this.autocompleteMessage = `${child} fields suggestions:`;
                        })
                        .catch(err => console.error(err));
                    return;
                }

                if (!exactMatch) {
                    this.filteredResults = [];
                    this.autocompleteMessage = `Invalid object: ${this.selectedObject}`;
                    return;
                }

                getFieldsForObject({ objectApiName: exactMatch.value })
                    .then(result => {
                        this.allFields = result;
                        this.filteredResults = result.map(f => ({
                            type: 'field',
                            label: f.value,
                            value: f.value,
                            lookup: f.lookupTo || null
                        }));
                        this.selectedObject = exactMatch.value;
                        this.path = [exactMatch.value];
                        this.autocompleteMessage = `${exactMatch.value} fields suggestions:`;
                    })
                    .catch(err => console.error(err));
                return;
            }

            if (exactMatch) {
                getFieldsForObject({ objectApiName: exactMatch.value })
                    .then(result => {
                        this.allFields = result;
                        this.filteredResults = result.map(f => ({
                            type: 'field',
                            label: f.value,
                            value: f.value,
                            lookup: f.lookupTo || null
                        }));
                        this.selectedObject = exactMatch.value;
                        this.path = [exactMatch.value];
                        this.autocompleteMessage = `${exactMatch.value} fields suggestions:`;
                    })
                    .catch(err => console.error(err));
                return;
            }

            if (matches.length > 0) {
                this.filteredResults = matches.map(m => ({
                    type: 'object',
                    label: m.value,
                    value: m.value,
                    isChild: m.isChild || false,
                    objectApiName: m.value
                }));
                this.autocompleteMessage = 'Objects suggestions:';
                return;
            }

            this.filteredResults = [];
            this.autocompleteMessage = 'Invalid object';
            return;
        }

        this.filteredResults = [];
        this.autocompleteMessage = '"from" Keyword not found';
    }

    resetSuggestions() {
        this.filteredResults = [];
        this.autocompleteMessage = '"from" Keyword not found';
        this.path = [];
        this.selectedObject = '';
        this.selectedFields = [];
    }

    handleCommaInput() {
        const parent = this.getCurrentObject();
        if (!parent) return;
        getFieldsForObject({ objectApiName: parent })
            .then(result => {
                this.allFields = result;
                this.filteredResults = result.map(f => ({
                    type: 'field',
                    label: f.value,
                    value: f.value,
                    lookup: f.lookupTo || null
                }));
                this.autocompleteMessage = `${parent} fields suggestions:`;
            })
            .catch(err => console.error(err));
    }

    startNestedQuery() {
    this.autocompleteMessage = `Childs loading...`;
    const parent = this.getCurrentObject();
    if (!parent) return;

    getChildRelationshipsForObject({ objectApiName: parent })
    .then(result => {
        (result || []).forEach(cr => {
            const relName = cr.relationshipName || cr.value || cr.label;
            const childApi = cr.lookupTo || cr.objectApiName || null;
            if (relName && childApi) {
                this.childRelationsCache[relName] = childApi;
            }
        });

        this.filteredResults = (result || []).map(cr => ({
            type: 'child',
            label: cr.relationshipName || cr.value,
            value: cr.relationshipName || cr.value,
            objectApiName: cr.lookupTo || cr.objectApiName,
            relationshipName: cr.relationshipName || cr.value,
            isChild: true
        }));
        this.autocompleteMessage = `Child objects of ${parent}:`;
    })
    .catch(err => console.error(err));
}


    endNestedQuery() {
        this.path.pop();
        const parent = this.getCurrentObject();
        if (parent) {
            getFieldsForObject({ objectApiName: parent })
            .then(result => {
                this.allFields = result;
                    this.filteredResults = result.map(f => ({
                        type: 'field',
                        label: f.value,
                        value: f.value,
                        lookup: f.lookupTo || null
                    }));
                    this.autocompleteMessage = `${parent} fields suggestions:`;
                })
                .catch(err => console.error(err));
        } else {
            this.resetSuggestions();
        }
    }

    handleResultSelect(event) {
        const el = event.currentTarget;
        const type = el.dataset.type;
        const value = el.dataset.value;

        if (type === 'object') {
            this.handleObjectSelect(value);
            return;
        }

        if (type === 'child') {
            const childApiName = el.dataset.objectapi || el.dataset.object || null;
            this.handleChildObjectSelect({ relName: value, childApiName });
            return;
        }

        if (type === 'field') {
            const lookup = el.dataset.lookup || null;
            this.handleFieldSelect({ field: value, lookup });
            return;
        }
    }

    handleObjectSelect(objectApiName) {
        if (!objectApiName) return;
        this.selectedObject = objectApiName;
        this.path = [objectApiName];
        getFieldsForObject({ objectApiName })
            .then(result => {
                this.allFields = result;
                this.filteredResults = result.map(f => ({
                    type: 'field',
                    label: f.value,
                    value: f.value,
                    lookup: f.lookupTo || null
                }));
                this.autocompleteMessage = `${objectApiName} fields suggestions:`;
            })
            .catch(err => console.error(err));

        this.inputquery = this.inputquery.replace(/(from\s+)[a-zA-Z0-9_]*/i, `$1${objectApiName}`) + ' ';
        const textarea = this.template.querySelector('textarea');
        if (textarea) textarea.value = this.inputquery;
    }

    handleChildObjectSelect({ relName, childApiName }) {
        if (!relName) return;
        if (childApiName) this.path.push(childApiName);

        const textarea = this.template.querySelector('textarea');
        if (!textarea) return;
        const cursorStart = textarea.selectionStart;
        const cursorEnd = textarea.selectionEnd;
        const before = this.inputquery.substring(0, cursorStart);
        const after = this.inputquery.substring(cursorEnd);
        const insertText = `SELECT FROM ${relName} `;
        this.inputquery = before + insertText + after;
        textarea.value = this.inputquery;
        textarea.selectionStart = textarea.selectionEnd = before.length + insertText.length;

        if (childApiName) {
            getFieldsForObject({ objectApiName: childApiName })
                .then(result => {
                    this.allFields = result;
                    this.filteredResults = result.map(f => ({
                        type: 'field',
                        label: f.value,
                        value: f.value,
                        lookup: f.lookupTo || null
                    }));
                    this.autocompleteMessage = `${childApiName} fields suggestions:`;
                })
                .catch(err => console.error(err));
        }
    }

    handleFieldSelect({ field, lookup }) {
        if (!field) return;

        if (field.endsWith('__r')) {
            field = field + '.';
            lookup = field.replace('__r.', '__c');
        } else {
            const textarea = this.template.querySelector('textarea');
            if (field.endsWith('.')) {
                const lookupObject = lookup;
                if (textarea) {
                    const start = textarea.selectionStart;
                    const end = textarea.selectionEnd;
                    this.inputquery =
                        this.inputquery.substring(0, start) +
                        field +
                        this.inputquery.substring(end);
                    textarea.value = this.inputquery;
                    const newPos = start + field.length;
                    textarea.selectionStart = textarea.selectionEnd = newPos;
                }
                this.lookupPrefix = field;
                if (lookupObject) {
                    getFieldsForObject({ objectApiName: lookupObject })
                    .then(result => {
                        this.allFields = result;
                        this.filteredResults = result.map(f => ({
                            type: 'field',
                            label: f.value,
                            value: f.value,
                            lookup: f.lookupTo || null
                        }));
                        this.autocompleteMessage = `${lookupObject} fields suggestions:`;
                    })
                    .catch(err => console.error(err));
                }
            return;
            }

            if (textarea) {
                const start = textarea.selectionStart;
                const beforeCursor = this.inputquery.substring(0, start);
                const match = beforeCursor.match(/([A-Za-z0-9_]+\.)$/);
                if (match) {
                    const lookupPrefix = match[1];
                    const replaceStart = start - lookupPrefix.length;
                    const replaceEnd = start;

                    const fieldPath = lookupPrefix + field;
                    this.inputquery =
                        this.inputquery.substring(0, replaceStart) +
                        fieldPath +
                        this.inputquery.substring(replaceEnd);

                    textarea.value = this.inputquery;
                    const newPos = replaceStart + fieldPath.length;
                    textarea.selectionStart = textarea.selectionEnd = newPos;
                    this.lookupPrefix = '';
                    return;
                }
            }

            let fieldPath = field;
            this.selectedFields = [...this.selectedFields, fieldPath];

            if (textarea) {
                const start = textarea.selectionStart;
                const end = textarea.selectionEnd;
                this.inputquery =
                    this.inputquery.substring(0, start) +
                    fieldPath +
                    this.inputquery.substring(end);
                textarea.value = this.inputquery;
                textarea.selectionStart = textarea.selectionEnd = start + fieldPath.length;
                textarea.focus();
            }
            this.lookupPrefix = '';
        }
    }

    getToggle() {
        const dropdown = this.template.querySelector('[data-id="dropdown"]');
        const icon = this.template.querySelector('.dropdown-icon p');
        if (!dropdown) return;

        if (dropdown.classList.contains('toggle')) {
            dropdown.classList.remove('toggle');
            icon.textContent = '\u25BC';
        } else {
            dropdown.classList.add('toggle');
            icon.textContent = '\u25B2';
        }
    }

    runQuery() {
        if (this.inputquery && !this.queryHistory.includes(this.inputquery.trim())) {
            this.queryHistory.unshift(this.inputquery.trim());
        }
        this.parseQuery(this.inputquery);
        getObjectData({ query: this.inputquery })
        .then(result => {
            const parsed = JSON.parse(result);
            if (typeof parsed === 'string') {
                this.queryError = parsed;
                this.tableData = [];
                this.recordCount = 0;
                return;
            }
            this.queryError = '';
            const rows = parsed || [];
            this.recordCount = rows.length;
            const flattened = [];
            rows.forEach(r => {
                const obj = {};
                this.flatten(r, obj, '');
                flattened.push(obj);
            });
            this.buildTable(flattened);
            this.updateCurrentObjectBasedOnCursor();
        })
        .catch(err => {
            this.queryError = err.body?.message || 'Unknown error';
            this.tableData = [];
            this.recordCount = 0;
        });

    }

    handleHistorySelect(event) {
        const selectedQuery = event.detail.value;
        this.inputquery = selectedQuery;
        const textarea = this.template.querySelector('textarea');
        if (textarea) textarea.value = selectedQuery;
    }

    async clearHistory() {
        const result = await LightningConfirm.open({
            message: 'Are you sure you want to clear query history?',
            variant: 'header',
            label: 'Confirm Clear'
        });
        if (result) {
            this.queryHistory = [];
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'History Cleared',
                    message: 'Query history was cleared successfully.',
                    variant: 'success'
                })
            );
        }
    }

    parseQuery(query) {
    const fromMatches = [...query.matchAll(/from\s+([A-Za-z0-9_]+)/gi)];
    if (fromMatches.length > 0) {
        const last = fromMatches[fromMatches.length - 1];
        this.selectedObject = last[1];
    }
    const selectMatch = query.match(/select\s+(.+?)\s+from/i);
    if (selectMatch) {
        let rawFields = selectMatch[1]
            .split(',')
            .map(f => f.trim())
            .filter(f => f.length > 0);

        this.selectedFields = rawFields.map(field =>
            field
                .split('.')
                .map(part => part.charAt(0).toUpperCase() + part.slice(1))
                .join('.')
        );
    }
}


    flatten(value, flat, prefix) {
        if (value === null || value === undefined) return;
        if (typeof value !== 'object') {
            if (prefix === 'Id' && !this.selectedFields.includes('Id')) {
                return;
            }
            if (prefix.endsWith('Id')) {
                const base = prefix.slice(0, -2);
                const relationshipPath = `${base}.Id`;
                if (this.selectedFields.includes(relationshipPath)) {
                    return;
                }
            }
            if (prefix) flat[prefix] = value;
            return;
        }
        if (value.records && Array.isArray(value.records)) {
            if (value.records.length > 0) {
                const first = value.records[0];
                Object.keys(first).forEach(k => {
                    if (k === 'attributes') return;
                    const newPrefix = prefix ? `${prefix}.${k}` : k;
                    this.flatten(first[k], flat, newPrefix);
                });
            }
            return;
        }
        Object.keys(value).forEach(k => {
            if (k === 'attributes') return;
            const newPrefix = prefix ? `${prefix}.${k}` : k;
            this.flatten(value[k], flat, newPrefix);
        });
    }

    cleanLabel(path) {
        const parts = path.split('.');
        if (parts.length === 1) {
            return `${this.selectedObject} ${parts[0]}`;
        }
        return parts.join(' ');
    }

    buildTable(flatRows) {
        this.tableData = [];
        this.columnLabels = [];
        if (!flatRows || flatRows.length === 0) return;
        let cols = new Set();
        flatRows.forEach(row => {
            Object.keys(row).forEach(k => cols.add(k));
        });
        const colArray = Array.from(cols);
        this.columnLabels = colArray.map(c => this.cleanLabel(c));
        this.tableData = flatRows.map((r, index) => ({
            id: index,
            cells: colArray.map(c => {
                const lastSegment = c.split('.').pop();
                const isIdField = lastSegment === 'Id' || c.endsWith('Id');
                if (isIdField && r[c]) {
                    return {
                        isLink: true,
                        value: '/' + r[c],
                        label: r[c]
                    };
                }
                return {
                    isLink: false,
                    value: r[c] || ''
                };
            })
        }));
    }

    copyAsExcel() {
        let tsv = '';
        tsv += this.columnLabels.join('\t') + '\n';
        this.tableData.forEach(row => {
            const rowValues = row.cells.map(cell => (cell.isLink ? cell.label : cell.value ?? ''));
            tsv += rowValues.join('\t') + '\n';
        });
        const textarea = document.createElement('textarea');
        textarea.value = tsv;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
        this.dispatchEvent(new ShowToastEvent({ title: 'Copied', message: 'Copied as Excel', variant: 'success' }));
    }

    copyAsCSV() {
        let csv = '';
        csv += this.columnLabels.map(col => `"${col}"`).join(',') + '\n';
        this.tableData.forEach(row => {
            const rowValues = row.cells.map(cell => {
                let value = cell.isLink ? cell.label : cell.value ?? '';
                value = String(value).replace(/"/g, '""');
                return `"${value}"`;
            });
            csv += rowValues.join(',') + '\n';
        });
        const textarea = document.createElement('textarea');
        textarea.value = csv;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
        this.dispatchEvent(new ShowToastEvent({ title: 'Copied', message: 'Copied as CSV', variant: 'success' }));
    }

    copyAsJSON() {
        const jsonData = this.tableData.map(row => {
            const obj = {};
            row.cells.forEach((cell, index) => {
                const key = this.columnLabels[index];
                obj[key] = cell.isLink ? cell.label : cell.value ?? '';
            });
            return obj;
        });
        const jsonString = JSON.stringify(jsonData, null, 2);
        const textarea = document.createElement('textarea');
        textarea.value = jsonString;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
        this.dispatchEvent(new ShowToastEvent({ title: 'Copied', message: 'Copied as JSON!', variant: 'success' }));
    }

    get hasRecords() {
        return this.recordCount && this.recordCount > 0;
    }

    get disableActions() {
        return !this.hasRecords;
    }

    handleCursorChange(event) {
        const textarea = this.template.querySelector('textarea');
        if (!textarea) return;
        this.cursorPos = textarea.selectionStart;
        this.updateCurrentObjectBasedOnCursor();
    }

    updateCurrentObjectBasedOnCursor() {
        const q = this.inputquery || '';
        const pos = this.cursorPos || 0;
        let stack = [];
        let i = 0;
        while (i < q.length) {
            if (q.substring(i).toUpperCase().startsWith('(SELECT')) {
                let j = i + 1;
                let depth = 1;
                let fromPos = -1;
                let relName = null;
                while (j < q.length && depth > 0) {
                    if (q.substring(j).toUpperCase().startsWith('(SELECT')) {
                        depth++;
                        j++;
                        continue;
                    }
                    if (depth === 1 && q.substring(j).toUpperCase().startsWith('FROM ')) {
                        fromPos = j + 5;
                        const match = q.substring(fromPos).match(/^([A-Za-z0-9_]+)/);
                        if (match) relName = match[1];
                    }
                    if (q[j] === '(') depth++;
                    if (q[j] === ')') depth--;
                    j++;
                }
                if (relName && depth === 0) {
                    stack.push({
                        start: i,
                        end: j - 1,
                        relName
                    });
                }
            }
            i++;
        }
        let active = null;
        stack.forEach(sq => {
            if (pos >= sq.start && pos <= sq.end) {
                active = sq;
            }
        });
        if (active) {
            const obj = this.getChildObjectFromRelName(active.relName);
            if (obj && this.currentObject !== obj) {
                this.currentObject = obj;
                this.loadFieldsForObject(obj);
            }
            return;
        }
        if (this.selectedObject && this.currentObject !== this.selectedObject) {
            this.currentObject = this.selectedObject;
            this.loadFieldsForObject(this.selectedObject);
        }
    }


    getChildObjectFromRelName(relName) {
        if (!relName) return null;
        if (this.childRelationsCache[relName]) return this.childRelationsCache[relName];
        const key = Object.keys(this.childRelationsCache).find(k => k.toLowerCase() === relName.toLowerCase());
        return key ? this.childRelationsCache[key] : null;
    }

    loadFieldsForObject(obj) {
        if (!obj) return;
        getFieldsForObject({ objectApiName: obj })
            .then(fields => {
                this.allFields = fields || [];
                this.filteredResults = (fields || []).map(f => ({
                    type: "field",
                    label: f.value,
                    value: f.value,
                    lookup: f.lookupTo || null
                }));
                this.autocompleteMessage = `${obj} fields suggestions:`;
            })
            .catch(err => console.error(err));
    }

}