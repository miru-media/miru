<?php

declare(strict_types=1);

namespace OCA\VideoEditor\Middleware;

use OCA\Files\Controller\ViewController;
use OCA\Files_Sharing\Controller\ShareController;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Middleware;

class ViewerCspMiddleware extends Middleware {

	/**
	 * Allow <video src="blob:" />
	 */
	public function afterController(Controller $controller, string $methodName, Response $response): Response {
		// WIP: avoid blobs in share; require online
		if (($controller instanceof ViewController) || ($controller instanceof ShareController)) {
			$response->getContentSecurityPolicy()?->addAllowedMediaDomain('blob:');
		}
		return $response;
	}

}
