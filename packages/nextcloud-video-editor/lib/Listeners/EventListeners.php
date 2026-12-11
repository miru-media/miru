<?php

declare(strict_types=1);

namespace OCA\VideoEditor\Listeners;

use OCA\Files\Event\LoadAdditionalScriptsEvent;
use OCA\VideoEditor\AppInfo\Application;
use OCP\App\IAppManager;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\Files\Template\RegisterTemplateCreatorEvent;
use OCP\Files\Template\TemplateFileCreator;
use OCP\IL10N;
use OCP\Util;

class EventListeners implements IEventListener {
	public function __construct(
		private readonly IL10N $l10n,
		private readonly IAppManager $appManager,
	) {
	}

	public function handle(Event $event): void {
		if ($event instanceof LoadAdditionalScriptsEvent) {
			Util::addScript(Application::APP_ID, 'files', 'files');
		} elseif ($event instanceof RegisterTemplateCreatorEvent) {
			$event->getTemplateManager()->registerTemplateFileCreator(function (): TemplateFileCreator {
				$projectFile = new TemplateFileCreator(
					Application::APP_ID,
					$this->l10n->t('Video project'),
					'.' . Application::FILE_EXTENSION,
				);
				$projectFile->addMimetype(Application::MIME_TYPE);
				$projectFile->addMimetype('application/octet-stream');
				$projectFile->setIconSvgInline(
					(string)file_get_contents($this->appManager->getAppPath(Application::APP_ID) . '/img/video-file.svg'),
				);
				$projectFile->setRatio(1);
				$projectFile->setOrder(10);
				$projectFile->setActionLabel($this->l10n->t('Create new video project'));
				return $projectFile;
			});
		}
	}
}
