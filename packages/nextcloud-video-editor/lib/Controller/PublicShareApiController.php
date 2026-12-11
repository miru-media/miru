<?php

/**
 * SPDX-FileCopyrightText: 2016-2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

declare(strict_types=1);

namespace OCA\VideoEditor\Controller;

use OCA\VideoEditor\DataUtil;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\PublicShareController;
use OCP\Constants;
use OCP\Files\Folder;
use OCP\IRequest;
use OCP\ISession;
use OCP\Share\IManager as ShareManager;

/**
 * @psalm-suppress UnusedClass
 */
class PublicShareApiController extends PublicShareController {
	public function __construct(
		string $appName,
		IRequest $request,
		ISession $session,
		private readonly ShareManager $shareManager,
	) {
		parent::__construct($appName, $request, $session, );
	}

	#[\Override]
	protected function getPasswordHash(): ?string {
		return $this->share->getPassword();
	}

	#[\Override]
	public function isValidToken(): bool {
		try {
			$this->share = $this->shareManager->getShareByToken($this->getToken());
			return true;
		} catch (ShareNotFound) {
			return false;
		}
	}

	#[\Override]
	protected function isPasswordProtected(): bool {
		return $this->share->isPasswordProtected();
	}

	/**
	 * Update a project file in a public share
	 */
	#[PublicPage]
	#[NoCSRFRequired]
	#[ApiRoute(verb: 'PUT', url: '/public/{token}/update')]
	public function update(string $token, string $file): Http\Response {
		if ($token === '' || $id === '') {
			return new DataResponse([], Http::STATUS_BAD_REQUEST);
		}

		try {
			$share = $this->shareManager->getShareByToken($token);
		} catch (ShareNotFound) {
			return new DataResponse([], Http::STATUS_NOT_FOUND);
		}

		if (($share->getPermissions() & Constants::PERMISSION_UPDATE) === 0) {
			return new DataResponse([], Http::STATUS_FORBIDDEN);
		}

		try {
			$shareNode = $share->getNode();

			$fileParam = $file;

			if ($shareNode instanceof Folder) {
				if ($fileParam === '') {
					return new DataResponse([], Http::STATUS_BAD_REQUEST);
				}

				$fileNode = $shareNode->get($fileParam);
				if ($fileNode instanceof Folder) {
					return new DataResponse([], Http::STATUS_BAD_REQUEST);
				}
			} else {
				$fileNode = $shareNode;
			}

			$update = DataUtil::getUpdateFromRequest($this->request);
			DataUtil::writeUpdateToFile($update, $fileNode);

			return new DataResponse([]);
		} catch (NotFoundException) {
			return new DataResponse([], Http::STATUS_NOT_FOUND);
		} catch (NotPermittedException) {
			return new DataResponse([], Http::STATUS_FORBIDDEN);
		} catch (\InvalidArgumentException) {
			return new DataResponse([], Http::STATUS_BAD_REQUEST);
		}
	}
}
