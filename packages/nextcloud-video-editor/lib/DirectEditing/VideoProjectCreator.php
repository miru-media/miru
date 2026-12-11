<?php

/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\VideoEditor\DirectEditing;

use OCA\VideoEditor\AppInfo\Application;
use OCP\DirectEditing\ACreateEmpty;
use OCP\Files\File;
use OCP\IL10N;

class VideoProjectCreator extends ACreateEmpty {
	public const string CREATOR_ID = 'videoproject';

	public function __construct(
		private readonly IL10N $l10n,
	) {
	}

	public function getId(): string {
		return self::CREATOR_ID;
	}

	public function getName(): string {
		return $this->l10n->t('Video project');
	}

	public function getExtension(): string {
		return Application::FILE_EXTENSION;
	}

	public function getMimetype(): string {
		return Application::MIME_TYPE;
	}

	public function create(File $file, ?string $creatorId = null, ?string $templateId = null): void {
		$file->putContent('\0');
	}
}
