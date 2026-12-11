<?php

declare(strict_types=1);

namespace OCA\VideoEditor\Listeners;

use OCA\VideoEditor\DirectEditing\VideoEditor;
use OCP\DirectEditing\RegisterDirectEditorEvent;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;

/** @template-implements IEventListener<RegisterDirectEditorEvent> */
class RegisterDirectEditorEventListener implements IEventListener {
	public function __construct(
		protected VideoEditor $editor,
	) {
	}

	public function handle(Event $event): void {
		if (!($event instanceof RegisterDirectEditorEvent)) {
			return;
		}

		xdebug_break();
		$event->register($this->editor);
	}
}
