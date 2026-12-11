<?php

declare(strict_types=1);

namespace OCA\VideoEditor\Controller;

use OCA\VideoEditor\DataUtil;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\Constants;
use OCP\Files\IRootFolder;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * @psalm-suppress UnusedClass
 */
class ApiController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private readonly IUserSession $userSession,
		private readonly IRootFolder $rootFolder,
	) {
		parent::__construct($appName, $request);
	}

	/**
	 * Update a project file
	 */
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[ApiRoute(verb: 'PUT', url: '/update/{id}')]
	public function update(string $id): Http\Response {
		$user = $this->userSession->getUser();
		$userFolder = $user ? $this->rootFolder->getUserFolder($user->getUID()) : null;
		$files = $userFolder->getById($id);

		if (!$files) {
			return new Http\NotFoundResponse();
		}

		$update = DataUtil::getUpdateFromRequest($this->request);

		$foundReadOnly = false;

		foreach ($files as $file) {
			$permissions = $file->getPermissions();

			if ($permissions & Constants::PERMISSION_UPDATE === 0) {
				$foundReadOnly = $foundReadOnly || ($permissions & Constants::PERMISSION_READ === 0);
				continue;
			}

			try {
				DataUtil::writeUpdateToFile($update, $file);
				return new Http\Response();
			} catch (Exception) {
			}
		}

		if ($foundReadOnly) {
			return new Http\DataResponse([], HTTP::STATUS_FORBIDDEN);
		}
		return new Http\NotFoundResponse();
	}
}
