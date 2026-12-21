import { alert, confirm } from '@nativescript-community/ui-dialogs';
import { pickFolder } from '@nativescript-community/ui-document-picker';
import { Folder, path } from '@nativescript/core';
import { lc } from '~/helpers/locale';
import { confirmRestartApp } from '~/utils/ui/index.common';
import { getAndroidRealPath, getItemsDataFolder, moveFileOrFolder, resetItemsDataFolder, setItemsDataFolder } from '~/utils/utils';

type ItemsDataPathRow = { title?: string; description?: unknown };

/** a long press on the row: back to the default folder, its files can follow */
export async function resetItemsDataPath(item: ItemsDataPathRow, updateItem: (item: ItemsDataPathRow, key: string) => void) {
    let result = await confirm({
        message: lc('reset_setting', item.title),
        okButtonText: lc('ok'),
        cancelButtonText: lc('cancel')
    });
    if (!result) {
        return;
    }
    const current = getItemsDataFolder();
    const resultPath = resetItemsDataFolder();
    if (resultPath && resultPath !== current) {
        item.description = resultPath;
        updateItem(item, 'id');

        result = await confirm({
            message: lc('move_items_data_files', current, resultPath),
            okButtonText: lc('ok'),
            cancelButtonText: lc('cancel')
        });
        if (result) {
            Folder.fromPath(current)
                .getEntitiesSync()
                .forEach((entity) => {
                    if (entity.name === 'db' || entity.name === 'item_images') {
                        moveFileOrFolder(entity.path, path.join(resultPath, entity.name));
                    }
                });
        }
        confirmRestartApp();
    }
}

/** a tap on the row: a folder to pick, its files can follow */
export async function pickItemsDataPath(item: ItemsDataPathRow, updateItem: (item: ItemsDataPathRow, key: string) => void) {
    const result = await pickFolder({
        permissions: {
            read: true,
            write: true,
            recursive: true,
            persistable: true
        }
    });
    const resultPath = result.folders[0];
    if (resultPath) {
        const toUsePath = getAndroidRealPath(resultPath);
        const current = getItemsDataFolder();
        if (toUsePath !== current) {
            setItemsDataFolder(toUsePath);
            item.description = toUsePath;
            updateItem(item, 'id');

            const confirmed = await confirm({
                message: lc('move_items_data_files', current, toUsePath),
                okButtonText: lc('ok'),
                cancelButtonText: lc('cancel')
            });
            if (confirmed) {
                Folder.fromPath(current)
                    .getEntitiesSync()
                    .forEach((entity) => {
                        if (entity.name === 'db' || entity.name === 'item_images') {
                            moveFileOrFolder(entity.path, path.join(toUsePath, entity.name), resultPath + '/' + entity.name);
                        }
                    });
            }
            alert({
                title: lc('setting_update'),
                message: lc('please_restart_app')
            });
        }
    }
}
