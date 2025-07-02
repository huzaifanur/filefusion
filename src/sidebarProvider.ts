import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { FileCombinerConfig } from './types';

export class SidebarProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'filefusion.explorer';
    private _view?: vscode.WebviewView;

    constructor(private readonly _extensionUri: vscode.Uri) {}

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(
            message => {
                switch (message.type) {
                    case 'saveSettings':
                        this._saveSettings(message.data);
                        break;
                    case 'loadSettings':
                        this._loadSettings();
                        break;
                    case 'previewFiles':
                        this._previewFiles(message.data);
                        break;
                }
            },
            undefined,
        );

        // Load initial settings
        this._loadSettings();
    }

    private _saveSettings(data: FileCombinerConfig) {
        const config = vscode.workspace.getConfiguration('filefusion');
        config.update('includedExtensions', data.includedExtensions.join(','), vscode.ConfigurationTarget.Workspace);
        config.update('excludePatterns', data.excludePatterns.join(','), vscode.ConfigurationTarget.Workspace);
        config.update('maxDepth', data.maxDepth, vscode.ConfigurationTarget.Workspace);
        
        vscode.window.showInformationMessage('FileFusion settings saved!');
    }

    private _loadSettings() {
        if (!this._view) return;

        const config = vscode.workspace.getConfiguration('filefusion');
        const settings = {
            includedExtensions: config.get('includedExtensions', 'go,js,ts,jsx,tsx'),
            excludePatterns: config.get('excludePatterns', 'test,mock,spec'),
            maxDepth: config.get('maxDepth', -1)
        };

        this._view.webview.postMessage({
            type: 'loadedSettings',
            data: settings
        });
    }

    private async _previewFiles(config: FileCombinerConfig) {
        if (!this._view) return;

        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            this._view.webview.postMessage({
                type: 'previewResult',
                data: { files: [], error: 'No workspace folder found' }
            });
            return;
        }

        try {
            const files = await this._getMatchingFiles(workspaceFolder.uri.fsPath, config);
            this._view.webview.postMessage({
                type: 'previewResult',
                data: { files, error: null }
            });
        } catch (error) {
            this._view.webview.postMessage({
                type: 'previewResult',
                data: { files: [], error: String(error) }
            });
        }
    }

    private async _getMatchingFiles(rootPath: string, config: FileCombinerConfig): Promise<string[]> {
        const files: string[] = [];
        
        const processDirectory = async (currentPath: string, currentDepth: number): Promise<void> => {
            if (config.maxDepth >= 0 && currentDepth > config.maxDepth) {
                return;
            }

            const entries = await fs.promises.readdir(currentPath, { withFileTypes: true });
            
            for (const entry of entries) {
                const fullPath = path.join(currentPath, entry.name);
                
                if (entry.isDirectory()) {
                    await processDirectory(fullPath, currentDepth + 1);
                } else if (entry.isFile()) {
                    const ext = path.extname(entry.name).slice(1);
                    const shouldInclude = config.includedExtensions.includes(ext);
                    const shouldExclude = config.excludePatterns.some(pattern => 
                        entry.name.toLowerCase().includes(pattern.toLowerCase())
                    );
                    
                    if (shouldInclude && !shouldExclude) {
                        files.push(path.relative(rootPath, fullPath));
                    }
                }
            }
        };

        await processDirectory(rootPath, 0);
        return files;
    }

    public refresh() {
        this._loadSettings();
    }

    private _getHtmlForWebview(webview: vscode.Webview) {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>FileFusion</title>
    <style>
        body {
            padding: 10px;
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
        }
        
        .setting-group {
            margin-bottom: 15px;
        }
        
        label {
            display: block;
            margin-bottom: 5px;
            font-weight: bold;
        }
        
        input[type="text"], input[type="number"] {
            width: 100%;
            padding: 6px;
            background-color: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            border-radius: 2px;
            box-sizing: border-box;
        }
        
        button {
            padding: 8px 16px;
            margin-right: 8px;
            margin-bottom: 8px;
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            border-radius: 2px;
            cursor: pointer;
        }
        
        button:hover {
            background-color: var(--vscode-button-hoverBackground);
        }
        
        .preview-section {
            margin-top: 20px;
            padding-top: 15px;
            border-top: 1px solid var(--vscode-panel-border);
        }
        
        .file-list {
            max-height: 200px;
            overflow-y: auto;
            background-color: var(--vscode-editor-background);
            border: 1px solid var(--vscode-input-border);
            padding: 8px;
            font-family: var(--vscode-editor-font-family);
            font-size: 12px;
        }
        
        .file-item {
            padding: 2px 0;
            border-bottom: 1px solid var(--vscode-panel-border);
        }
        
        .file-item:last-child {
            border-bottom: none;
        }
        
        .error {
            color: var(--vscode-errorForeground);
            font-style: italic;
        }
        
        small {
            color: var(--vscode-descriptionForeground);
            font-size: 11px;
        }
    </style>
</head>
<body>
    <h3>FileFusion Settings</h3>
    
    <div class="setting-group">
        <label for="extensions">Include Extensions:</label>
        <input type="text" id="extensions" placeholder="go,js,ts,jsx,tsx" />
        <small>Comma-separated file extensions</small>
    </div>
    
    <div class="setting-group">
        <label for="excludePatterns">Exclude Patterns:</label>
        <input type="text" id="excludePatterns" placeholder="test,mock,spec" />
        <small>Exclude files containing these terms</small>
    </div>
    
    <div class="setting-group">
        <label for="maxDepth">Max Depth:</label>
        <input type="number" id="maxDepth" value="-1" />
        <small>-1 for unlimited depth</small>
    </div>
    
    <button onclick="saveSettings()">Save Settings</button>
    <button onclick="previewFiles()">Preview Files</button>
    
    <div class="preview-section">
        <h4>File Preview:</h4>
        <div id="filePreview" class="file-list">
            Click "Preview Files" to see matching files
        </div>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        
        function saveSettings() {
            const extensions = document.getElementById('extensions').value.split(',').map(s => s.trim()).filter(s => s);
            const excludePatterns = document.getElementById('excludePatterns').value.split(',').map(s => s.trim()).filter(s => s);
            const maxDepth = parseInt(document.getElementById('maxDepth').value);
            
            vscode.postMessage({
                type: 'saveSettings',
                data: {
                    includedExtensions: extensions,
                    excludePatterns: excludePatterns,
                    maxDepth: maxDepth
                }
            });
        }
        
        function previewFiles() {
            const extensions = document.getElementById('extensions').value.split(',').map(s => s.trim()).filter(s => s);
            const excludePatterns = document.getElementById('excludePatterns').value.split(',').map(s => s.trim()).filter(s => s);
            const maxDepth = parseInt(document.getElementById('maxDepth').value);
            
            vscode.postMessage({
                type: 'previewFiles',
                data: {
                    includedExtensions: extensions,
                    excludePatterns: excludePatterns,
                    maxDepth: maxDepth
                }
            });
        }
        
        window.addEventListener('message', event => {
            const message = event.data;
            
            switch (message.type) {
                case 'loadedSettings':
                    document.getElementById('extensions').value = message.data.includedExtensions;
                    document.getElementById('excludePatterns').value = message.data.excludePatterns;
                    document.getElementById('maxDepth').value = message.data.maxDepth;
                    break;
                    
                case 'previewResult':
                    const previewDiv = document.getElementById('filePreview');
                    if (message.data.error) {
                        previewDiv.innerHTML = '<div class="error">' + message.data.error + '</div>';
                    } else {
                        const files = message.data.files;
                        if (files.length === 0) {
                            previewDiv.innerHTML = '<div>No matching files found</div>';
                        } else {
                            previewDiv.innerHTML = files.map(file => 
                                '<div class="file-item">' + file + '</div>'
                            ).join('');
                        }
                    }
                    break;
            }
        });
        
        // Request initial settings load
        vscode.postMessage({ type: 'loadSettings' });
    </script>
</body>
</html>`;
    }
}