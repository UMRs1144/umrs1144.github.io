<?php

namespace Drupal\umrs1144;

/**
 * Un fichier a changé sur GitHub depuis que l'éditeur l'a ouvert.
 */
final class ConflitException extends \RuntimeException {

  public function __construct(public readonly string $chemin) {
    parent::__construct('« ' . $chemin . ' » a été modifié entre-temps (autre éditeur ou import). Rechargez la page : vos modifications sont gardées en brouillon et seront réappliquées.');
  }

}
