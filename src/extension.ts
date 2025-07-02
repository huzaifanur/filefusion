import * as vscode from 'vscode';
import { SidebarProvider } from './sidebarProvider';
import { FileCombiner } from './fileCombiner';

export function activate(context: vscode.ExtensionContext) {
    const sidebarProvider = new SidebarProvider(context.extensionUri);
    const fileCombiner = new FileCombiner();

    // Register sidebar provider
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider('filefusion.explorer', sidebarProvider)
    );

    // Register combine files command
    const combineFilesCommand = vscode.commands.registerCommand(
        'filefusion.combineFiles',
        async (uri: vscode.Uri) => {
            if (!uri || !uri.fsPath) {
                vscode.window.showErrorMessage('Please select a folder to combine files from.');
                return;
            }

            try {
                const config = vscode.workspace.getConfiguration('filefusion');
                const result = await fileCombiner.combineFiles(uri.fsPath, {
                    includedExtensions: config.get('includedExtensions', 'go,js,ts,jsx,tsx').split(',').map(ext => ext.trim()),
                    excludePatterns: config.get('excludePatterns', 'test,mock,spec').split(',').map(pattern => pattern.trim()),
                    maxDepth: config.get('maxDepth', -1)
                });

                vscode.window.showInformationMessage(
                    `Successfully combined ${result.fileCount} files into ${result.outputFile}`
                );
            } catch (error) {
                vscode.window.showErrorMessage(`Error combining files: ${error}`);
            }
        }
    );

    // Register refresh command
    const refreshCommand = vscode.commands.registerCommand('filefusion.refreshView', () => {
        sidebarProvider.refresh();
    });

    context.subscriptions.push(combineFilesCommand, refreshCommand);
}

export function deactivate() {}