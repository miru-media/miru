<?php

declare(strict_types=1);

namespace OCA\VideoEditor\AppInfo;

use OCA\Files\Event\LoadAdditionalScriptsEvent;
use OCA\VideoEditor\Listeners\EventListeners;
use OCA\VideoEditor\Listeners\RegisterDirectEditorEventListener;
use OCA\VideoEditor\Middleware\ViewerCspMiddleware;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\DirectEditing\RegisterDirectEditorEvent;
use OCP\Files\Template\RegisterTemplateCreatorEvent;
use OCP\Util;

class Application extends App implements IBootstrap {
	public const string APP_ID = 'videoeditor';

	public const string FILE_EXTENSION = 'miru';
	public const string MIME_TYPE = 'application/vnd.miru';

	public function __construct() {
		parent::__construct(self::APP_ID);
	}

	public function register(IRegistrationContext $context): void {
		require_once __DIR__ . '/../../vendor/autoload.php';

		// TODO: Direct editing response
		// $context->registerEventListener(RegisterDirectEditorEvent::class, RegisterDirectEditorEventListener::class);

		$context->registerEventListener(LoadAdditionalScriptsEvent::class, EventListeners::class);
		$context->registerEventListener(RegisterTemplateCreatorEvent::class, EventListeners::class);

		$viewerVersion = 'viewer-' . (Util::getVersion()[0] >= 36 ? '36':'35');
		Util::addInitScript(Application::APP_ID, $viewerVersion);
		Util::addStyle(Application::APP_ID, $viewerVersion);
		$context->registerMiddleware(ViewerCspMiddleware::class, true);
	}

	public function boot(IBootContext $context): void {
	}
}
