<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\VideoEditor\DirectEditing;

use OCA\VideoEditor\AppInfo\Application;
use OCP\AppFramework\Http\NotFoundResponse;
use OCP\AppFramework\Http\Response;
use OCP\DirectEditing\IEditor;
use OCP\DirectEditing\IToken;
use OCP\IAppConfig;
use OCP\IL10N;

class VideoEditor implements IEditor {
	public function __construct(
		private readonly IL10N $l10n,
		private readonly IAppConfig $appConfig,
	) {
	}

	public function getId(): string {
		return Application::APP_ID;
	}

	public function getName(): string {
		return $this->l10n->t('Video Editor');
	}

	/**
	 * A list of mimetypes that should open the editor by default
	 *
	 * @return string[]
	 */
	public function getMimetypes(): array {
		return [Application::MIME_TYPE];
	}

	/**
	 * A list of mimetypes that can be opened in the editor optionally
	 *
	 * @return string[]
	 */
	public function getMimetypesOptional(): array {
		return ['application/octet-stream'];
	}

	/**
	 * Return a list of file creation options to be presented to the user
	 *
	 * @return VideoProjectCreator[]
	 */
	public function getCreators(): array {
		return [new VideoProjectCreator($this->l10n, $this->appConfig)];
	}

	/**
	 * Return if the view is able to securely view a file without downloading it to the browser
	 */
	public function isSecure(): bool {
		return false;
	}

	/**
	 * Return a template response for displaying the editor
	 *
	 * open can only be called once when the client requests the editor with a one-time-use token
	 * For handling editing and later requests, editors need to impelement their own token handling and take care of invalidation
	 *
	 * This behavior is similar to the current direct editing implementation in collabora where we generate a one-time token and switch over to the regular wopi token for the actual editing/saving process
	 */
	public function open(IToken $token): Response {
		return new NotFoundResponse();
	}
}
